import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import 'dotenv/config';
import { eq } from 'drizzle-orm';

import { db } from '../src/db/index.ts';
import { userProfiles } from '../src/db/schema.ts';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  getOrCreateUserProfile,
} from '../src/db/repository.ts';
import { createApiRouter } from '../src/server/routes.ts';
import {
  getCertificateWithRequirements,
  listCertificateServices,
} from '../src/server/phase2/certificates.ts';
import {
  executeIntegrationPreparation,
  getIntegrationCapabilities,
} from '../src/server/phase2/integrations.ts';
import { matchDocumentsForApplication } from '../src/server/phase2/matching.ts';
import { extractInformationFromRelevantDocs } from '../src/server/phase2/extraction.ts';
import {
  confirmApplicationFields,
  createApplicationSession,
  deleteApplicationSession,
  getAuditLogsForApplication,
  getOwnedApplicationSession,
  getUserApplicationDetail,
  listUserApplications,
  markApplicationCompletedByUser,
  markPortalFieldProgress,
  pauseApplicationSession,
  recordAuditLog,
  resumeApplicationSession,
  saveExtractedFieldProposals,
  updateApplicationState,
  validateConfirmedFieldsForPreparation,
} from '../src/server/phase2/repository.ts';

async function runPhase2Tests() {
  console.log('--- Agent Thozhan Phase 2 Verification Suite ---');

  // 1. Integration Capability Honesty Checks
  const prevApi = process.env.ESEVAI_OFFICIAL_API_ENABLED;
  const prevAuto = process.env.ESEVAI_AUTOMATION_AUTHORIZED;
  delete process.env.ESEVAI_OFFICIAL_API_ENABLED;
  delete process.env.ESEVAI_AUTOMATION_AUTHORIZED;

  const cap = getIntegrationCapabilities();
  assert.equal(cap.status, 'ASSISTED_MODE_ONLY');
  assert.equal(cap.recommendedMode, 'MODE_C_ASSISTED');
  assert.equal(cap.officialApi.available, false);
  assert.equal(cap.authorizedAutomation.available, false);
  assert.equal(cap.assistedMode.available, true);
  console.log('[PASS] Integration capabilities accurately report ASSISTED_MODE_ONLY');

  // 2. Mode A / Mode B Safe Fallback Checks
  const fallbackA = await executeIntegrationPreparation({
    requestedMode: 'MODE_A_OFFICIAL_API',
    certificateSlug: 'nativity-certificate',
    portalUrl: 'https://www.tnesevai.tn.gov.in/Citizen/',
    confirmedFields: [
      {
        fieldKey: 'applicantName',
        fieldLabel: 'Applicant Full Name',
        confirmedValue: 'Kavin Kumar',
        sourceDocumentTitle: 'Synthetic ID',
        portalFieldCompleted: false,
      },
    ],
  });
  assert.equal(fallbackA.executedMode, 'MODE_C_ASSISTED');
  assert.equal(fallbackA.fallbackUsed, true);
  assert.equal(fallbackA.nextAppStatus, 'AWAITING_USER_ACTION');
  assert.equal(fallbackA.preparedFormPayload[0].confirmedValue, 'Kavin Kumar');

  const fallbackB = await executeIntegrationPreparation({
    requestedMode: 'MODE_B_AUTHORIZED_AUTOMATION',
    certificateSlug: 'nativity-certificate',
    portalUrl: 'https://www.tnesevai.tn.gov.in/Citizen/',
    confirmedFields: fallbackA.preparedFormPayload,
  });
  assert.equal(fallbackB.executedMode, 'MODE_C_ASSISTED');
  assert.equal(fallbackB.fallbackUsed, true);
  console.log('[PASS] Mode A & Mode B safely fall back to Mode C without data loss');

  if (prevApi !== undefined) process.env.ESEVAI_OFFICIAL_API_ENABLED = prevApi;
  if (prevAuto !== undefined) process.env.ESEVAI_AUTOMATION_AUTHORIZED = prevAuto;

  // 3. HTTP Endpoint Auth Guards & Public Catalog Checks
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const testUidsToDelete: string[] = [];

  try {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const intRes = await fetch(`${baseUrl}/api/integration-status`);
    assert.equal(intRes.status, 200);
    const intJson = (await intRes.json()) as {
      capabilities: { status: string };
    };
    assert.equal(intJson.capabilities.status, 'ASSISTED_MODE_ONLY');

    // Protected Phase 2 routes reject unauthenticated callers
    for (const [method, endpoint] of [
      ['GET', '/api/applications'],
      ['POST', '/api/applications'],
      ['GET', '/api/applications/1'],
      ['POST', '/api/applications/1/match-documents'],
      ['POST', '/api/applications/1/extract-information'],
      ['POST', '/api/applications/1/confirm-information'],
      ['POST', '/api/applications/1/prepare'],
      ['POST', '/api/applications/1/assisted-progress'],
      ['GET', '/api/applications/1/progress'],
      ['POST', '/api/applications/1/pause'],
      ['POST', '/api/applications/1/resume'],
      ['DELETE', '/api/applications/1'],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, { method });
      assert.equal(r.status, 401, `Expected 401 for ${method} ${endpoint}`);
    }
    console.log('[PASS] Phase 2 API routes enforce authentication (401)');

    // 4. Full End-to-End Database & Service Verification (when Cloud SQL configured)
    if (process.env.SQL_HOST && process.env.SQL_USER) {
      const certRes = await fetch(`${baseUrl}/api/certificates`);
      assert.equal(certRes.status, 200);
      const certs = await listCertificateServices();
      assert.ok(certs.length >= 3);
      const nativityCert = certs.find((c) => c.slug === 'nativity-certificate');
      assert.ok(nativityCert, 'Nativity Certificate should be seeded');

      const certDetails = await getCertificateWithRequirements(nativityCert.id);
      assert.ok(certDetails?.requirements);
      const reqs = certDetails.requirements;

      const userA = await getOrCreateUserProfile(
        'test_uid_alice_p2',
        'alice_p2@example.com',
        'Alice P2'
      );
      const userB = await getOrCreateUserProfile(
        'test_uid_bob_p2',
        'bob_p2@example.com',
        'Bob P2'
      );
      testUidsToDelete.push(userA.uid, userB.uid);

      // Start session for Alice when wallet is empty -> missing docs
      const sessionA = await createApplicationSession({
        userId: userA.id,
        ownerUid: userA.uid,
        certificateId: nativityCert.id,
        requirementVersion: reqs.version,
        activeIntegrationMode: 'MODE_C_ASSISTED',
        integrationStatus: 'ASSISTED_MODE_ONLY',
      });

      const emptyMatch = await matchDocumentsForApplication({
        uid: userA.uid,
        userId: userA.id,
        applicationId: sessionA.id,
        requiredCategorySlugs: reqs.requiredCategorySlugsJson,
        optionalCategorySlugs: reqs.optionalCategorySlugsJson,
      });
      assert.equal(emptyMatch.allRequiredPresent, false);
      assert.ok(emptyMatch.missingRequiredCategories.includes('identity'));
      assert.ok(emptyMatch.missingRequiredCategories.includes('residence-nativity'));
      console.log('[PASS] Missing Phase 1 document detection blocks progression');

      // Add 2 documents for Alice with conflicting district values so conflict detection is tested
      const docIdentity = await createDocumentRecord({
        userId: userA.id,
        ownerUid: userA.uid,
        categorySlug: 'identity',
        title: 'Synthetic Voter ID Card',
        originalFilename: 'voter_id.png',
        mimeType: 'image/png',
        fileSizeBytes: 2048,
        storageKey: `test_uid_alice_p2/${Date.now()}_id.png`,
        checksumSha256: '1'.repeat(64),
        verificationStatus: 'verified',
        docSummary: 'Holder Name: Ananya Sundar, DOB: 14/05/2001',
        aiNotes: 'Synthetic ID',
        stage: 'completed',
        ocrProvider: 'local-heuristic',
        extractedText:
          'Applicant Name: Ananya Sundar\nDate of Birth: 14/05/2001\nFather Name: Sundar Rajan\nAddress: 12 Gandhi Nagar, Adyar, Chennai',
        detectedCategorySlug: 'identity',
        confidenceScore: 90,
      });

      const docResidence = await createDocumentRecord({
        userId: userA.id,
        ownerUid: userA.uid,
        categorySlug: 'residence-nativity',
        title: 'Synthetic Residence Proof',
        originalFilename: 'residence.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 4096,
        storageKey: `test_uid_alice_p2/${Date.now()}_res.pdf`,
        checksumSha256: '2'.repeat(64),
        verificationStatus: 'pending',
        docSummary: 'Residence proof for Ananya Sundar',
        aiNotes: 'Synthetic Residence',
        stage: 'completed',
        ocrProvider: 'local-heuristic',
        extractedText:
          'Applicant Name: Ananya Sundar\nPlace of Birth: Madurai\nYears of Residence: 12 Years\nDistrict: Chennai\nAddress: 44 Anna Salai, Madurai',
        detectedCategorySlug: 'residence-nativity',
        confidenceScore: 85,
      });

      assert.ok(docIdentity && docResidence);

      const fullMatch = await matchDocumentsForApplication({
        uid: userA.uid,
        userId: userA.id,
        applicationId: sessionA.id,
        requiredCategorySlugs: reqs.requiredCategorySlugsJson,
        optionalCategorySlugs: reqs.optionalCategorySlugsJson,
      });
      assert.equal(fullMatch.allRequiredPresent, true);
      assert.equal(fullMatch.missingRequiredCategories.length, 0);

      // Extract fields strictly from Alice's matched docs
      const { proposals } = await extractInformationFromRelevantDocs({
        relevantDocs: [
          {
            id: docIdentity.id,
            title: docIdentity.title,
            originalFilename: docIdentity.originalFilename,
            categorySlug: docIdentity.categorySlug,
            extractedText: docIdentity.extractedText,
            docSummary: docIdentity.docSummary,
          },
          {
            id: docResidence.id,
            title: docResidence.title,
            originalFilename: docResidence.originalFilename,
            categorySlug: docResidence.categorySlug,
            extractedText: docResidence.extractedText,
            docSummary: docResidence.docSummary,
          },
        ],
        formFields: reqs.formFieldsSchemaJson,
        allowAi: false,
      });

      const nameProp = proposals.find((p) => p.fieldKey === 'applicantName');
      assert.equal(nameProp?.extractedValue, 'Ananya Sundar');
      assert.ok(nameProp?.sourceDocumentId);

      // Residential address appears differently in docIdentity vs docResidence -> must detect conflict!
      const addrProp = proposals.find((p) => p.fieldKey === 'residentialAddress');
      assert.equal(addrProp?.extractionStatus, 'conflicting');
      assert.ok((addrProp?.conflictCandidates?.length ?? 0) >= 2);
      console.log('[PASS] Field extraction provenance & cross-document conflict detection');

      await saveExtractedFieldProposals({
        applicationId: sessionA.id,
        userId: userA.id,
        proposals,
      });

      // Confirm ONLY one field -> preparation gate MUST fail
      const partialConfirm = await confirmApplicationFields({
        applicationId: sessionA.id,
        userId: userA.id,
        formFields: reqs.formFieldsSchemaJson,
        inputs: [{ fieldKey: 'applicantName', action: 'confirm' }],
      });
      assert.equal(partialConfirm.allRequiredConfirmed, false);

      const detailBeforeAllConfirmed = await getUserApplicationDetail(
        userA.uid,
        sessionA.id
      );
      assert.ok(detailBeforeAllConfirmed);
      const gateBlocked = validateConfirmedFieldsForPreparation(
        reqs.formFieldsSchemaJson,
        detailBeforeAllConfirmed.extractedFields
      );
      assert.equal(gateBlocked.ready, false);
      assert.ok(gateBlocked.missingFieldKeys.includes('residentialAddress'));

      // Re-run extraction save and verify confirmed 'applicantName' is NOT overwritten
      await saveExtractedFieldProposals({
        applicationId: sessionA.id,
        userId: userA.id,
        proposals,
      });
      const detailAfterReExtract = await getUserApplicationDetail(
        userA.uid,
        sessionA.id
      );
      const savedNameRow = detailAfterReExtract?.extractedFields.find(
        (f) => f.fieldKey === 'applicantName'
      );
      assert.equal(savedNameRow?.confirmationStatus, 'confirmed');
      assert.equal(savedNameRow?.confirmedValue, 'Ananya Sundar');

      // Confirm all remaining required fields
      const fullConfirm = await confirmApplicationFields({
        applicationId: sessionA.id,
        userId: userA.id,
        formFields: reqs.formFieldsSchemaJson,
        inputs: [
          { fieldKey: 'dateOfBirth', action: 'confirm' },
          { fieldKey: 'parentOrGuardianName', action: 'confirm' },
          { fieldKey: 'birthPlace', action: 'confirm' },
          { fieldKey: 'yearsOfResidence', action: 'confirm' },
          {
            fieldKey: 'residentialAddress',
            action: 'correct',
            value: '12 Gandhi Nagar, Adyar, Chennai 600020',
          },
          { fieldKey: 'district', action: 'confirm' },
        ],
      });
      assert.equal(fullConfirm.allRequiredConfirmed, true);

      const gateOpen = validateConfirmedFieldsForPreparation(
        reqs.formFieldsSchemaJson,
        fullConfirm.fields
      );
      assert.equal(gateOpen.ready, true);
      console.log('[PASS] Explicit field confirmation gate & confirmed-value preservation');

      // Pause & Resume + Assisted Portal Progress + Completed by User
      await pauseApplicationSession(userA.uid, sessionA.id);
      const pausedRow = await getOwnedApplicationSession(userA.uid, sessionA.id);
      assert.equal(pausedRow?.status, 'PAUSED');

      await resumeApplicationSession(userA.uid, sessionA.id);
      await updateApplicationState(userA.uid, sessionA.id, {
        status: 'AWAITING_USER_ACTION',
        currentStep: 5,
      });
      await markPortalFieldProgress({
        applicationId: sessionA.id,
        userId: userA.id,
        fieldKey: 'applicantName',
        completed: true,
      });
      await markApplicationCompletedByUser(userA.uid, sessionA.id);
      await recordAuditLog({
        applicationId: sessionA.id,
        userId: userA.id,
        eventType: 'COMPLETED_BY_USER',
        message: 'Citizen confirmed submission on official portal.',
      });

      const logs = await getAuditLogsForApplication(sessionA.id, userA.id);
      assert.ok(logs.length >= 2);
      // Ensure audit logs never store raw extracted PII values
      const serializedLogs = JSON.stringify(logs);
      assert.equal(serializedLogs.includes('Ananya Sundar'), false);
      assert.equal(serializedLogs.includes('14/05/2001'), false);
      console.log('[PASS] Pause/resume, assisted checklist, explicit completion & non-PII audit logs');

      // Multi-User Isolation: Bob CANNOT read, pause, resume, or delete Alice's application
      assert.equal(await getOwnedApplicationSession(userB.uid, sessionA.id), null);
      assert.equal(await getUserApplicationDetail(userB.uid, sessionA.id), null);
      assert.equal(await pauseApplicationSession(userB.uid, sessionA.id), null);
      assert.equal(await deleteApplicationSession(userB.uid, sessionA.id), null);
      const bobApps = await listUserApplications(userB.uid);
      assert.equal(bobApps.some((a) => a.id === sessionA.id), false);
      console.log('[PASS] Phase 2 multi-user isolation verified');

      // Cleanup test records created by this run
      await deleteApplicationSession(userA.uid, sessionA.id);
      await deleteDocumentRecord(userA.uid, docIdentity.id);
      await deleteDocumentRecord(userA.uid, docResidence.id);
    }
  } finally {
    server.close();
    for (const uid of testUidsToDelete) {
      await db.delete(userProfiles).where(eq(userProfiles.uid, uid)).catch(() => {});
    }
  }

  console.log('--- All Phase 2 checks passed! ---');
}

runPhase2Tests().catch((err) => {
  console.error('Phase 2 verification failed:', err);
  process.exit(1);
});
