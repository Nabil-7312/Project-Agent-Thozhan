import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import 'dotenv/config';

import {
  deletePrivateFile,
  MAX_FILE_SIZE_BYTES,
  readPrivateFile,
  savePrivateFile,
  validateUploadedFile,
} from '../src/server/storage.ts';
import {
  createSignedDocumentToken,
  verifySignedDocumentToken,
} from '../src/server/auth.ts';
import { runOcrExtraction } from '../src/server/ocr.ts';
import { classifyDocumentContent } from '../src/server/classifier.ts';
import { generateAgentGuidance } from '../src/server/agent.ts';
import { createApiRouter } from '../src/server/routes.ts';
import {
  createDocumentRecord,
  DEFAULT_CATEGORIES,
  deleteDocumentRecord,
  getOrCreateUserProfile,
  getUserDocumentById,
  listUserDocuments,
  updateDocumentRecord,
} from '../src/db/repository.ts';

async function runTests() {
  console.log('--- Agent Thozhan Phase 1 Verification Suite ---');

  // 1. Storage & File Validation Tests
  const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n(SYNTHETIC INCOME CERTIFICATE)\nendobj\n%%EOF');
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  const pdfMeta = validateUploadedFile(validPdf, 'application/pdf', 'sample.pdf');
  assert.equal(pdfMeta.mimeType, 'application/pdf');
  assert.equal(pdfMeta.extension, '.pdf');

  const pngMeta = validateUploadedFile(validPng, 'image/png', 'sample.png');
  assert.equal(pngMeta.mimeType, 'image/png');

  const jpgMeta = validateUploadedFile(validJpg, 'image/jpeg', 'sample.jpg');
  assert.equal(jpgMeta.mimeType, 'image/jpeg');

  assert.throws(
    () => validateUploadedFile(Buffer.from('not-a-pdf'), 'application/pdf', 'spoof.pdf'),
    /valid PDF header/
  );
  assert.throws(
    () => validateUploadedFile(validPng, 'application/x-msdownload', 'malware.exe'),
    /Unsupported file extension/
  );
  assert.throws(
    () => validateUploadedFile(Buffer.alloc(MAX_FILE_SIZE_BYTES + 1), 'application/pdf', 'huge.pdf'),
    /10 MB/
  );

  // Private storage save, read, and delete
  process.env.VAULT_STORAGE_DIR = './.tmp_test_vault';
  const saved = await savePrivateFile('test_user_a', validPdf, '.pdf');
  assert.ok(saved.storageKey.startsWith('test_user_a/'));
  assert.equal(saved.checksumSha256.length, 64);

  const loaded = await readPrivateFile(saved.storageKey);
  assert.deepEqual(loaded, validPdf);

  await assert.rejects(
    () => readPrivateFile('../../etc/passwd'),
    /escaped private vault boundary/
  );

  await deletePrivateFile(saved.storageKey);
  await fs.rm(path.resolve('./.tmp_test_vault'), { recursive: true, force: true });
  console.log('[PASS] Storage validation, path confinement, save/read/delete');

  // 2. Signed URL Token Tests
  const signed = createSignedDocumentToken(42, 'uid_alice', 60);
  const verified = verifySignedDocumentToken(signed.token, 42);
  assert.ok(verified);
  assert.equal(verified.uid, 'uid_alice');
  assert.equal(verifySignedDocumentToken(signed.token, 99), null);
  assert.equal(verifySignedDocumentToken(signed.token + 'tamper', 42), null);
  console.log('[PASS] Signed short-lived URL token generation & verification');

  // 3. OCR & Classifier Fallback Tests (works when AI unavailable)
  const ocrResult = await runOcrExtraction({
    buffer: validPdf,
    mimeType: 'application/pdf',
    originalFilename: 'synthetic_income_certificate.pdf',
    allowAi: false,
  });
  assert.equal(ocrResult.ocrProvider, 'local-heuristic');
  assert.ok(ocrResult.extractedText.includes('SYNTHETIC INCOME CERTIFICATE'));

  const classResult = await classifyDocumentContent({
    extractedText: ocrResult.extractedText,
    originalFilename: 'synthetic_income_certificate.pdf',
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    allowAi: false,
  });
  assert.equal(classResult.categorySlug, 'income-revenue');
  console.log('[PASS] Modular OCR & Classification deterministic fallback');

  // 4. Agent Guidance Tests
  const agentRes = await generateAgentGuidance({
    userMessage: 'What should I upload first?',
    uploadedCategorySlugs: ['identity'],
    preferredLanguage: 'bilingual',
    citizenName: 'Test Citizen',
  });
  assert.equal(agentRes.completedCount, 1);
  assert.equal(agentRes.nextStep?.categorySlug, 'residence-nativity');
  assert.ok(agentRes.replyTa.length > 0);
  console.log('[PASS] Agent Thozhan bilingual one-document-at-a-time guidance');

  // 5. HTTP API Unauthorized Rejection & Connectivity Tests
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');

    // Protected routes must reject unauthenticated callers
    for (const protectedPath of [
      '/api/profile',
      '/api/dashboard',
      '/api/documents',
      '/api/documents/1',
      '/api/documents/1/content',
    ]) {
      const r = await fetch(`${baseUrl}${protectedPath}`);
      assert.equal(r.status, 401, `Expected 401 for ${protectedPath}, got ${r.status}`);
    }
    console.log('[PASS] API health & 401 unauthorized rejection checks');

    // 6. Database CRUD & Multi-User Isolation Tests (when Cloud SQL env is present)
    if (process.env.SQL_HOST && process.env.SQL_USER) {
      const catRes = await fetch(`${baseUrl}/api/categories`);
      assert.equal(catRes.status, 200);

      const userA = await getOrCreateUserProfile('test_uid_alice_p1', 'alice@example.com', 'Alice');
      const userB = await getOrCreateUserProfile('test_uid_bob_p1', 'bob@example.com', 'Bob');

      const doc = await createDocumentRecord({
        userId: userA.id,
        ownerUid: userA.uid,
        categorySlug: 'income-revenue',
        title: 'Synthetic Income Test',
        originalFilename: 'synthetic_income.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: validPdf.length,
        storageKey: `test_uid_alice_p1/${Date.now()}_test.pdf`,
        checksumSha256: 'a'.repeat(64),
        verificationStatus: 'pending',
        docSummary: 'Synthetic test summary',
        aiNotes: 'Test notes',
        stage: 'fallback_stored',
        ocrProvider: 'local-heuristic',
        extractedText: 'SYNTHETIC INCOME',
        detectedCategorySlug: 'income-revenue',
        confidenceScore: 80,
      });

      assert.ok(doc);
      // Owner Alice can read and update
      const aliceFetch = await getUserDocumentById(userA.uid, doc.id);
      assert.ok(aliceFetch);

      const aliceList = await listUserDocuments(userA.uid);
      assert.ok(aliceList.some((d) => d.id === doc.id));

      const updated = await updateDocumentRecord(userA.uid, doc.id, {
        verificationStatus: 'verified',
      });
      assert.equal(updated?.verificationStatus, 'verified');

      // Other user Bob CANNOT read, update, or delete Alice's document
      const bobFetch = await getUserDocumentById(userB.uid, doc.id);
      assert.equal(bobFetch, null);

      const bobUpdate = await updateDocumentRecord(userB.uid, doc.id, {
        title: 'Hacked Title',
      });
      assert.equal(bobUpdate, null);

      const bobDelete = await deleteDocumentRecord(userB.uid, doc.id);
      assert.equal(bobDelete, null);

      // Owner Alice deletes cleanly
      const aliceDelete = await deleteDocumentRecord(userA.uid, doc.id);
      assert.equal(aliceDelete?.id, doc.id);

      console.log('[PASS] Cloud SQL PostgreSQL CRUD & multi-user isolation verified');
    } else {
      console.log('[INFO] SQL_HOST not injected in test shell; DB CRUD skipped in local shell');
    }
  } finally {
    server.close();
  }

  console.log('--- All Phase 1 checks passed! ---');
}

runTests().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
