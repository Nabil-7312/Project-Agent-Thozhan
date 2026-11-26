import express from 'express';
import multer from 'multer';
import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  createDocumentRecord,
  deleteAllUserDocuments,
  deleteDocumentRecord,
  getAllCategories,
  getUserConsents,
  getUserDocumentById,
  getUserStorageUsage,
  listUserDocuments,
  updateDocumentRecord,
  updateUserProfile,
  upsertUserConsent,
} from '../db/repository.ts';
import {
  createSignedDocumentToken,
  requireAuth,
  verifySignedDocumentToken,
  type AuthRequest,
} from './auth.ts';
import {
  deletePrivateFile,
  MAX_FILE_SIZE_BYTES,
  readPrivateFile,
  savePrivateFile,
  validateUploadedFile,
} from './storage.ts';
import { runOcrExtraction } from './ocr.ts';
import { classifyDocumentContent } from './classifier.ts';
import {
  generateAgentGuidance,
  GUIDED_CITIZEN_CHECKLIST,
} from './agent.ts';
import { createPhase2Router } from './phase2/routes.ts';

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const VALID_VERIFICATION_STATUSES = new Set([
  'pending',
  'verified',
  'needs_review',
]);

const VALID_CONSENT_TYPES = new Set([
  'vault_storage',
  'ocr_processing',
  'ai_classification',
]);

const VALID_LANGUAGES = new Set(['en', 'ta', 'bilingual']);

function sanitizeDocResponse(doc: NonNullable<Awaited<ReturnType<typeof getUserDocumentById>>>) {
  const { storageKey: _omitted, ...safeDoc } = doc;
  return safeDoc;
}

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'agent-thozhan-vault',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/categories', async (_req: Request, res: Response) => {
    try {
      const categories = await getAllCategories();
      res.json({ categories });
    } catch (error) {
      console.error('Error fetching categories:', error);
      res.status(500).json({
        error: 'Unable to load document categories.',
        code: 'CATEGORIES_FETCH_ERROR',
      });
    }
  });

  router.get('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = req.profile!;
      const consents = await getUserConsents(profile.id);
      const storageUsedBytes = await getUserStorageUsage(profile.uid);
      res.json({
        profile,
        consents,
        storageUsedBytes,
      });
    } catch (error) {
      console.error('Error loading profile:', error);
      res.status(500).json({
        error: 'Unable to load your citizen profile.',
        code: 'PROFILE_FETCH_ERROR',
      });
    }
  });

  router.put('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = req.profile!;
      const { fullName, phone, district, preferredLanguage, onboardingCompleted } =
        req.body ?? {};

      if (
        fullName !== undefined &&
        (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 100)
      ) {
        return res.status(400).json({
          error: 'Full name must be between 2 and 100 characters.',
          code: 'VALIDATION_ERROR',
        });
      }

      if (
        phone !== undefined &&
        phone !== null &&
        phone !== '' &&
        (typeof phone !== 'string' || !/^[0-9+\-\s]{7,20}$/.test(phone.trim()))
      ) {
        return res.status(400).json({
          error: 'Please enter a valid phone number.',
          code: 'VALIDATION_ERROR',
        });
      }

      if (
        district !== undefined &&
        (typeof district !== 'string' || district.trim().length < 2 || district.trim().length > 60)
      ) {
        return res.status(400).json({
          error: 'Please choose a valid district.',
          code: 'VALIDATION_ERROR',
        });
      }

      if (
        preferredLanguage !== undefined &&
        !VALID_LANGUAGES.has(preferredLanguage)
      ) {
        return res.status(400).json({
          error: 'Preferred language must be en, ta, or bilingual.',
          code: 'VALIDATION_ERROR',
        });
      }

      const updated = await updateUserProfile(profile.uid, {
        fullName: fullName !== undefined ? fullName.trim() : undefined,
        phone:
          phone === undefined
            ? undefined
            : phone === null || phone.trim() === ''
            ? null
            : phone.trim(),
        district: district !== undefined ? district.trim() : undefined,
        preferredLanguage,
        onboardingCompleted:
          typeof onboardingCompleted === 'boolean' ? onboardingCompleted : undefined,
      });

      const consents = await getUserConsents(profile.id);
      const storageUsedBytes = await getUserStorageUsage(profile.uid);

      res.json({
        profile: updated,
        consents,
        storageUsedBytes,
      });
    } catch (error) {
      console.error('Error updating profile:', error);
      res.status(500).json({
        error: 'Unable to update your profile right now.',
        code: 'PROFILE_UPDATE_ERROR',
      });
    }
  });

  router.get('/consents', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const consents = await getUserConsents(req.profile!.id);
      res.json({ consents });
    } catch (error) {
      console.error('Error fetching consents:', error);
      res.status(500).json({
        error: 'Unable to fetch consent records.',
        code: 'CONSENT_FETCH_ERROR',
      });
    }
  });

  router.post('/consents', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const { consentType, granted } = req.body ?? {};
      if (!VALID_CONSENT_TYPES.has(consentType) || typeof granted !== 'boolean') {
        return res.status(400).json({
          error: 'Invalid consent payload.',
          code: 'VALIDATION_ERROR',
        });
      }

      const record = await upsertUserConsent(
        req.profile!.id,
        consentType,
        granted,
        req.headers['user-agent']
      );
      const consents = await getUserConsents(req.profile!.id);
      res.json({ record, consents });
    } catch (error) {
      console.error('Error updating consent:', error);
      res.status(500).json({
        error: 'Unable to update consent preferences.',
        code: 'CONSENT_UPDATE_ERROR',
      });
    }
  });

  router.get('/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = req.profile!;
      const [allDocs, categories, storageUsedBytes] = await Promise.all([
        listUserDocuments(profile.uid),
        getAllCategories(),
        getUserStorageUsage(profile.uid),
      ]);

      const totalDocuments = allDocs.length;
      const verifiedDocuments = allDocs.filter(
        (d) => d.verificationStatus === 'verified'
      ).length;
      const pendingDocuments = allDocs.filter(
        (d) => d.verificationStatus === 'pending' || d.verificationStatus === 'needs_review'
      ).length;

      const categoryCounts = new Map<string, number>();
      for (const doc of allDocs) {
        const slug = doc.categorySlug ?? 'other';
        categoryCounts.set(slug, (categoryCounts.get(slug) ?? 0) + 1);
      }

      const categoryBreakdown = categories.map((cat) => ({
        ...cat,
        count: categoryCounts.get(cat.slug) ?? 0,
      }));

      const recentDocuments = allDocs.slice(0, 5).map((d) => ({
        id: d.id,
        title: d.title,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        fileSizeBytes: d.fileSizeBytes,
        verificationStatus: d.verificationStatus,
        categorySlug: d.categorySlug,
        categoryNameEn: d.categoryNameEn,
        categoryNameTa: d.categoryNameTa,
        processingStage: d.processingStage,
        createdAt: d.createdAt,
      }));

      res.json({
        summary: {
          totalDocuments,
          verifiedDocuments,
          pendingDocuments,
          storageUsedBytes,
          storageQuotaBytes: profile.storageQuotaBytes,
        },
        categoryBreakdown,
        recentDocuments,
        checklist: GUIDED_CITIZEN_CHECKLIST,
      });
    } catch (error) {
      console.error('Error building dashboard:', error);
      res.status(500).json({
        error: 'Unable to load dashboard summary.',
        code: 'DASHBOARD_ERROR',
      });
    }
  });

  router.get('/documents', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const categorySlug =
        typeof req.query.category === 'string' ? req.query.category : undefined;
      const verificationStatus =
        typeof req.query.status === 'string' ? req.query.status : undefined;

      const docs = await listUserDocuments(req.profile!.uid, {
        search,
        categorySlug,
        verificationStatus,
      });

      res.json({ documents: docs });
    } catch (error) {
      console.error('Error listing documents:', error);
      res.status(500).json({
        error: 'Unable to fetch documents from your wallet.',
        code: 'DOCUMENTS_LIST_ERROR',
      });
    }
  });

  router.post(
    '/documents/upload',
    requireAuth,
    (req: AuthRequest, res: Response, next: NextFunction) => {
      uploadMiddleware.single('file')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
              error: 'File is larger than the 10 MB maximum allowed size.',
              code: 'FILE_TOO_LARGE',
            });
          }
          return res.status(400).json({
            error: `Upload error: ${err.message}`,
            code: 'UPLOAD_ERROR',
          });
        }
        if (err) {
          return res.status(400).json({
            error: 'Invalid multipart upload request.',
            code: 'UPLOAD_ERROR',
          });
        }
        return next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      const profile = req.profile!;
      const file = req.file;
      if (!file) {
        return res.status(400).json({
          error: 'Please select a single PDF, JPG, JPEG, or PNG file to upload.',
          code: 'MISSING_FILE',
        });
      }

      let savedKey: string | null = null;
      try {
        const consents = await getUserConsents(profile.id);
        const consentMap = new Map(consents.map((c) => [c.consentType, c.granted]));

        if (consentMap.get('vault_storage') === false) {
          return res.status(403).json({
            error:
              'Vault storage consent is currently turned off in Security Settings. Please enable it to store documents.',
            code: 'CONSENT_REQUIRED',
          });
        }

        let validated;
        try {
          validated = validateUploadedFile(
            file.buffer,
            file.mimetype,
            file.originalname
          );
        } catch (validationErr) {
          return res.status(415).json({
            error:
              validationErr instanceof Error
                ? validationErr.message
                : 'Unsupported or invalid document file.',
            code: 'INVALID_FILE',
          });
        }

        const currentUsage = await getUserStorageUsage(profile.uid);
        if (currentUsage + validated.sizeBytes > profile.storageQuotaBytes) {
          return res.status(413).json({
            error: 'Your 50 MB private vault quota is full. Delete unused files to continue.',
            code: 'QUOTA_EXCEEDED',
          });
        }

        const customTitle =
          typeof req.body?.title === 'string' && req.body.title.trim().length > 0
            ? req.body.title.trim().slice(0, 100)
            : null;
        const hintCategorySlug =
          typeof req.body?.categorySlug === 'string'
            ? req.body.categorySlug.trim()
            : 'auto';

        const saved = await savePrivateFile(
          profile.uid,
          file.buffer,
          validated.extension
        );
        savedKey = saved.storageKey;

        const allowOcr = consentMap.get('ocr_processing') !== false;
        const allowAi = consentMap.get('ai_classification') !== false;

        const categories = await getAllCategories();
        const ocr = await runOcrExtraction({
          buffer: file.buffer,
          mimeType: validated.mimeType,
          originalFilename: file.originalname,
          allowAi: allowOcr && allowAi,
        });

        const classification = await classifyDocumentContent({
          extractedText: ocr.extractedText,
          originalFilename: file.originalname,
          categories,
          hintCategorySlug,
          allowAi,
        });

        const finalTitle = customTitle ?? classification.suggestedTitle;
        const stage =
          ocr.ocrProvider === 'gemini' || classification.usedAi
            ? 'completed'
            : 'fallback_stored';

        const created = await createDocumentRecord({
          userId: profile.id,
          ownerUid: profile.uid,
          categorySlug: classification.categorySlug,
          title: finalTitle,
          originalFilename: file.originalname,
          mimeType: validated.mimeType,
          fileSizeBytes: validated.sizeBytes,
          storageKey: saved.storageKey,
          checksumSha256: saved.checksumSha256,
          verificationStatus: 'pending',
          docSummary: ocr.summary,
          aiNotes: classification.reason,
          stage,
          ocrProvider: ocr.ocrProvider,
          extractedText: ocr.extractedText,
          detectedCategorySlug: classification.categorySlug,
          confidenceScore: classification.confidenceScore,
        });

        if (!created) {
          throw new Error('Document record creation returned empty.');
        }

        res.status(201).json({
          document: sanitizeDocResponse(created),
          classification,
          ocrProvider: ocr.ocrProvider,
        });
      } catch (error) {
        if (savedKey) {
          await deletePrivateFile(savedKey).catch(() => {});
        }
        console.error('Document upload failed:', error);
        res.status(500).json({
          error: 'Could not store document safely. Please try again.',
          code: 'UPLOAD_STORAGE_ERROR',
        });
      }
    }
  );

  router.get('/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return res.status(400).json({
        error: 'Invalid document ID.',
        code: 'INVALID_ID',
      });
    }

    try {
      const doc = await getUserDocumentById(req.profile!.uid, docId);
      if (!doc) {
        return res.status(404).json({
          error: 'Document not found or access denied.',
          code: 'DOCUMENT_NOT_FOUND',
        });
      }
      res.json({ document: sanitizeDocResponse(doc) });
    } catch (error) {
      console.error('Error fetching document:', error);
      res.status(500).json({
        error: 'Failed to retrieve document details.',
        code: 'DOCUMENT_FETCH_ERROR',
      });
    }
  });

  router.patch('/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return res.status(400).json({
        error: 'Invalid document ID.',
        code: 'INVALID_ID',
      });
    }

    try {
      const { title, categorySlug, verificationStatus } = req.body ?? {};
      if (
        title !== undefined &&
        (typeof title !== 'string' || title.trim().length < 2 || title.trim().length > 100)
      ) {
        return res.status(400).json({
          error: 'Document title must be between 2 and 100 characters.',
          code: 'VALIDATION_ERROR',
        });
      }

      if (
        verificationStatus !== undefined &&
        !VALID_VERIFICATION_STATUSES.has(verificationStatus)
      ) {
        return res.status(400).json({
          error: 'Invalid verification status.',
          code: 'VALIDATION_ERROR',
        });
      }

      const updated = await updateDocumentRecord(req.profile!.uid, docId, {
        title: title !== undefined ? title.trim() : undefined,
        categorySlug:
          typeof categorySlug === 'string' ? categorySlug.trim() : undefined,
        verificationStatus,
      });

      if (!updated) {
        return res.status(404).json({
          error: 'Document not found or access denied.',
          code: 'DOCUMENT_NOT_FOUND',
        });
      }

      res.json({ document: sanitizeDocResponse(updated) });
    } catch (error) {
      console.error('Error updating document:', error);
      res.status(500).json({
        error: 'Unable to update document details.',
        code: 'DOCUMENT_UPDATE_ERROR',
      });
    }
  });

  router.post(
    '/documents/:id/signed-url',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const docId = Number(req.params.id);
      if (!Number.isInteger(docId) || docId <= 0) {
        return res.status(400).json({
          error: 'Invalid document ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const doc = await getUserDocumentById(req.profile!.uid, docId);
        if (!doc) {
          return res.status(404).json({
            error: 'Document not found or access denied.',
            code: 'DOCUMENT_NOT_FOUND',
          });
        }

        const download = req.body?.download === true;
        const { token, expiresAt } = createSignedDocumentToken(
          doc.id,
          req.profile!.uid,
          120
        );

        const signedUrl = `/api/documents/${doc.id}/content?token=${encodeURIComponent(
          token
        )}${download ? '&download=1' : ''}`;

        res.json({
          signedUrl,
          expiresAt,
          ttlSeconds: 120,
        });
      } catch (error) {
        console.error('Error generating signed URL:', error);
        res.status(500).json({
          error: 'Could not issue secure preview link.',
          code: 'SIGNED_URL_ERROR',
        });
      }
    }
  );

  router.get('/documents/:id/content', async (req: Request, res: Response) => {
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return res.status(400).json({
        error: 'Invalid document ID.',
        code: 'INVALID_ID',
      });
    }

    let ownerUid: string | null = null;
    const tokenParam = typeof req.query.token === 'string' ? req.query.token : null;

    if (tokenParam) {
      const payload = verifySignedDocumentToken(tokenParam, docId);
      if (!payload) {
        return res.status(401).json({
          error: 'Preview link is invalid or expired. Please request a fresh preview.',
          code: 'SIGNED_URL_EXPIRED',
        });
      }
      ownerUid = payload.uid;
    } else {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          error: 'Authentication or signed access token is required.',
          code: 'AUTH_REQUIRED',
        });
      }
      try {
        const decoded = await adminAuth.verifyIdToken(
          authHeader.slice('Bearer '.length).trim()
        );
        ownerUid = decoded.uid;
      } catch {
        return res.status(401).json({
          error: 'Invalid or expired authentication token.',
          code: 'AUTH_INVALID_TOKEN',
        });
      }
    }

    try {
      const doc = await getUserDocumentById(ownerUid, docId);
      if (!doc) {
        return res.status(404).json({
          error: 'Document not found or access denied.',
          code: 'DOCUMENT_NOT_FOUND',
        });
      }

      const buffer = await readPrivateFile(doc.storageKey);
      const isDownload = req.query.download === '1';
      const safeName = doc.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');

      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
      );
      return res.send(buffer);
    } catch (error) {
      console.error('Error streaming private document:', error);
      return res.status(500).json({
        error: 'Unable to retrieve document content from private storage.',
        code: 'STORAGE_READ_ERROR',
      });
    }
  });

  router.delete('/documents/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
      return res.status(400).json({
        error: 'Invalid document ID.',
        code: 'INVALID_ID',
      });
    }

    try {
      const deleted = await deleteDocumentRecord(req.profile!.uid, docId);
      if (!deleted) {
        return res.status(404).json({
          error: 'Document not found or access denied.',
          code: 'DOCUMENT_NOT_FOUND',
        });
      }

      await deletePrivateFile(deleted.storageKey);
      res.json({ deletedId: deleted.id, message: 'Document permanently deleted.' });
    } catch (error) {
      console.error('Error deleting document:', error);
      res.status(500).json({
        error: 'Failed to delete document.',
        code: 'DOCUMENT_DELETE_ERROR',
      });
    }
  });

  router.delete('/documents', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const deletedRows = await deleteAllUserDocuments(req.profile!.uid);
      await Promise.all(
        deletedRows.map((row) => deletePrivateFile(row.storageKey).catch(() => {}))
      );
      res.json({
        deletedCount: deletedRows.length,
        message: 'All documents removed from your private vault.',
      });
    } catch (error) {
      console.error('Error clearing vault:', error);
      res.status(500).json({
        error: 'Failed to clear vault documents.',
        code: 'VAULT_CLEAR_ERROR',
      });
    }
  });

  router.post('/agent/guide', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = req.profile!;
      const message =
        typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 500) : '';
      const lastUploadedTitle =
        typeof req.body?.lastUploadedTitle === 'string'
          ? req.body.lastUploadedTitle.trim().slice(0, 120)
          : undefined;

      const userDocs = await listUserDocuments(profile.uid);
      const uploadedSlugs = userDocs
        .map((d) => d.categorySlug)
        .filter((slug): slug is string => Boolean(slug));

      const guidance = await generateAgentGuidance({
        userMessage: message || 'Please help me check what document I should upload next.',
        uploadedCategorySlugs: uploadedSlugs,
        preferredLanguage: profile.preferredLanguage,
        lastUploadedTitle,
        citizenName: profile.fullName,
      });

      res.json(guidance);
    } catch (error) {
      console.error('Error generating agent guidance:', error);
      res.status(500).json({
        error: 'Document assistant is temporarily unavailable.',
        code: 'AGENT_ERROR',
      });
    }
  });

  router.use('/', createPhase2Router());

  return router;
}
