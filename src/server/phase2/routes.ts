import express from 'express';
import type { Request, Response } from 'express';
import { requireAuth, type AuthRequest } from '../auth.ts';
import {
  getAllCategories,
  getUserConsents,
  getUserDocumentById,
  listUserDocuments,
} from '../../db/repository.ts';
import {
  getCertificateWithRequirements,
  listCertificateServices,
} from './certificates.ts';
import {
  executeIntegrationPreparation,
  getIntegrationCapabilities,
  type IntegrationMode,
} from './integrations.ts';
import {
  matchDocumentsForApplication,
  type CategoryRequirementMatch,
} from './matching.ts';
import {
  extractInformationFromRelevantDocs,
  type SourceDocumentInput,
} from './extraction.ts';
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
  type FieldConfirmationInput,
} from './repository.ts';
import type { CertificateFormFieldDef } from '../../db/schema.ts';

const VALID_MODES = new Set<IntegrationMode>([
  'MODE_A_OFFICIAL_API',
  'MODE_B_AUTHORIZED_AUTOMATION',
  'MODE_C_ASSISTED',
]);

async function buildRequirementMatchesReadOnly(params: {
  uid: string;
  requiredCategorySlugs: string[];
  optionalCategorySlugs: string[];
}): Promise<{
  requirementMatches: CategoryRequirementMatch[];
  missingRequiredCategories: string[];
  allRequiredPresent: boolean;
}> {
  const [userDocs, categories] = await Promise.all([
    listUserDocuments(params.uid),
    getAllCategories(),
  ]);
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  const allTargets: Array<{ slug: string; isRequired: boolean }> = [
    ...params.requiredCategorySlugs.map((slug) => ({ slug, isRequired: true })),
    ...params.optionalCategorySlugs
      .filter((slug) => !params.requiredCategorySlugs.includes(slug))
      .map((slug) => ({ slug, isRequired: false })),
  ];

  const missingRequiredCategories: string[] = [];
  const requirementMatches: CategoryRequirementMatch[] = allTargets.map(
    (target) => {
      const catInfo = catMap.get(target.slug);
      const matchingDocs = userDocs.filter((d) => d.categorySlug === target.slug);

      let status: CategoryRequirementMatch['status'] = 'missing';
      if (matchingDocs.length > 0) {
        if (matchingDocs.some((d) => d.verificationStatus === 'verified')) {
          status = 'available';
        } else if (
          matchingDocs.some((d) => d.verificationStatus === 'needs_review')
        ) {
          status = 'needs_review';
        } else {
          status = 'pending_verification';
        }
      } else if (target.isRequired) {
        missingRequiredCategories.push(target.slug);
      }

      return {
        categorySlug: target.slug,
        categoryNameEn: catInfo?.nameEn ?? target.slug,
        categoryNameTa: catInfo?.nameTa ?? '',
        isRequired: target.isRequired,
        status,
        matchedDocuments: matchingDocs.map((d) => ({
          id: d.id,
          title: d.title,
          originalFilename: d.originalFilename,
          verificationStatus: d.verificationStatus,
          processingStage: d.processingStage,
          createdAt: d.createdAt,
        })),
      };
    }
  );

  return {
    requirementMatches,
    missingRequiredCategories,
    allRequiredPresent: missingRequiredCategories.length === 0,
  };
}

export function createPhase2Router() {
  const router = express.Router();

  router.get('/certificates', async (_req: Request, res: Response) => {
    try {
      const certificates = await listCertificateServices();
      res.json({ certificates });
    } catch (error) {
      console.error('Error fetching starter certificates:', error);
      res.status(500).json({
        error: 'Unable to load e-Sevai starter certificate catalog.',
        code: 'CERTIFICATES_ERROR',
      });
    }
  });

  router.get(
    '/certificates/:id/requirements',
    async (req: Request, res: Response) => {
      const certId = Number(req.params.id);
      if (!Number.isInteger(certId) || certId <= 0) {
        return res.status(400).json({
          error: 'Invalid certificate ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const result = await getCertificateWithRequirements(certId);
        if (!result) {
          return res.status(404).json({
            error: 'Certificate service not found.',
            code: 'CERTIFICATE_NOT_FOUND',
          });
        }
        res.json(result);
      } catch (error) {
        console.error('Error loading certificate requirements:', error);
        res.status(500).json({
          error: 'Unable to load certificate document requirements.',
          code: 'REQUIREMENTS_ERROR',
        });
      }
    }
  );

  router.get('/integration-status', (_req: Request, res: Response) => {
    res.json({ capabilities: getIntegrationCapabilities() });
  });

  router.post(
    '/applications',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const certId = Number(req.body?.certificateId);
      if (!Number.isInteger(certId) || certId <= 0) {
        return res.status(400).json({
          error: 'Please select a valid starter certificate.',
          code: 'VALIDATION_ERROR',
        });
      }

      try {
        const profile = req.profile!;
        const certData = await getCertificateWithRequirements(certId);
        if (!certData || !certData.requirements) {
          return res.status(404).json({
            error: 'Selected certificate service was not found.',
            code: 'CERTIFICATE_NOT_FOUND',
          });
        }

        const capabilities = getIntegrationCapabilities();
        const session = await createApplicationSession({
          userId: profile.id,
          ownerUid: profile.uid,
          certificateId: certData.certificate.id,
          requirementVersion: certData.requirements.version,
          activeIntegrationMode: capabilities.recommendedMode,
          integrationStatus: capabilities.status,
        });

        const matching = await matchDocumentsForApplication({
          uid: profile.uid,
          userId: profile.id,
          applicationId: session.id,
          requiredCategorySlugs:
            certData.requirements.requiredCategorySlugsJson,
          optionalCategorySlugs:
            certData.requirements.optionalCategorySlugsJson,
        });

        const nextStatus = matching.allRequiredPresent
          ? 'DOCUMENT_CHECK'
          : 'MISSING_DOCUMENTS';

        await updateApplicationState(profile.uid, session.id, {
          status: nextStatus,
          currentStep: 2,
          lastError: matching.allRequiredPresent
            ? null
            : 'Required supporting documents are missing from your Phase 1 Document Wallet.',
        });

        await recordAuditLog({
          applicationId: session.id,
          userId: profile.id,
          eventType: 'DOCUMENTS_MATCHED',
          message: matching.allRequiredPresent
            ? 'Initial Phase 1 Document Wallet check found all required categories.'
            : 'Initial Phase 1 Document Wallet check detected missing required documents.',
          metadata: {
            matchedCount: matching.matchedDocRecords.length,
            missingRequiredCount: matching.missingRequiredCategories.length,
          },
        });

        const detail = await getUserApplicationDetail(profile.uid, session.id);
        res.status(201).json({
          ...detail,
          requirementMatches: matching.requirementMatches,
          missingRequiredCategories: matching.missingRequiredCategories,
          allRequiredPresent: matching.allRequiredPresent,
        });
      } catch (error) {
        console.error('Error creating application session:', error);
        res.status(500).json({
          error: 'Could not start certificate application session.',
          code: 'APPLICATION_CREATE_ERROR',
        });
      }
    }
  );

  router.get(
    '/applications',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const applications = await listUserApplications(req.profile!.uid);
        res.json({ applications });
      } catch (error) {
        console.error('Error listing applications:', error);
        res.status(500).json({
          error: 'Unable to fetch your e-Sevai application sessions.',
          code: 'APPLICATIONS_LIST_ERROR',
        });
      }
    }
  );

  router.get(
    '/applications/:id',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const detail = await getUserApplicationDetail(req.profile!.uid, appId);
        if (!detail) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        const reqs = detail.requirements;
        const matchSummary = reqs
          ? await buildRequirementMatchesReadOnly({
              uid: req.profile!.uid,
              requiredCategorySlugs: reqs.requiredCategorySlugsJson,
              optionalCategorySlugs: reqs.optionalCategorySlugsJson,
            })
          : {
              requirementMatches: [],
              missingRequiredCategories: [],
              allRequiredPresent: false,
            };

        res.json({
          ...detail,
          ...matchSummary,
          capabilities: getIntegrationCapabilities(),
        });
      } catch (error) {
        console.error('Error retrieving application detail:', error);
        res.status(500).json({
          error: 'Unable to load application session details.',
          code: 'APPLICATION_DETAIL_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/match-documents',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const profile = req.profile!;
        const detail = await getUserApplicationDetail(profile.uid, appId);
        if (!detail || !detail.requirements) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        if (detail.session.status === 'PAUSED') {
          return res.status(409).json({
            error: 'Session is currently paused. Resume it before matching documents.',
            code: 'APPLICATION_PAUSED',
          });
        }

        const matching = await matchDocumentsForApplication({
          uid: profile.uid,
          userId: profile.id,
          applicationId: appId,
          requiredCategorySlugs:
            detail.requirements.requiredCategorySlugsJson,
          optionalCategorySlugs:
            detail.requirements.optionalCategorySlugsJson,
        });

        let nextStatus = detail.session.status;
        let nextStep = detail.session.currentStep;

        if (!matching.allRequiredPresent) {
          nextStatus = 'MISSING_DOCUMENTS';
          nextStep = 2;
        } else if (
          detail.session.status === 'DRAFT' ||
          detail.session.status === 'MISSING_DOCUMENTS' ||
          detail.session.status === 'DOCUMENT_CHECK'
        ) {
          nextStatus = 'DOCUMENT_CHECK';
          nextStep = Math.max(2, detail.session.currentStep);
        }

        await updateApplicationState(profile.uid, appId, {
          status: nextStatus as typeof detail.session.status & never,
          currentStep: nextStep,
          lastError: matching.allRequiredPresent
            ? null
            : 'Required supporting documents are missing from your Phase 1 Document Wallet.',
        });

        await recordAuditLog({
          applicationId: appId,
          userId: profile.id,
          eventType: 'DOCUMENTS_MATCHED',
          message: matching.allRequiredPresent
            ? 'Refreshed Phase 1 document check: all required categories matched.'
            : 'Refreshed Phase 1 document check: missing required categories detected.',
          metadata: {
            matchedCount: matching.matchedDocRecords.length,
            missingRequiredCount: matching.missingRequiredCategories.length,
          },
        });

        const updatedDetail = await getUserApplicationDetail(profile.uid, appId);
        res.json({
          ...updatedDetail,
          requirementMatches: matching.requirementMatches,
          missingRequiredCategories: matching.missingRequiredCategories,
          allRequiredPresent: matching.allRequiredPresent,
        });
      } catch (error) {
        console.error('Error matching Phase 1 documents:', error);
        res.status(500).json({
          error: 'Unable to check Phase 1 Document Wallet records.',
          code: 'DOCUMENT_MATCH_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/extract-information',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const profile = req.profile!;
        const detail = await getUserApplicationDetail(profile.uid, appId);
        if (!detail || !detail.requirements) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        if (detail.session.status === 'PAUSED') {
          return res.status(409).json({
            error: 'Application is paused. Resume the session to extract information.',
            code: 'APPLICATION_PAUSED',
          });
        }

        const bodyConsent = req.body?.extractionConsentGranted;
        const effectiveConsent =
          bodyConsent === true || detail.session.extractionConsentGranted;

        if (!effectiveConsent) {
          return res.status(403).json({
            error:
              'Explicit user consent is required before extracting information from your matched documents.',
            code: 'EXTRACTION_CONSENT_REQUIRED',
          });
        }

        if (bodyConsent === true && !detail.session.extractionConsentGranted) {
          await updateApplicationState(profile.uid, appId, {
            extractionConsentGranted: true,
          });
          await recordAuditLog({
            applicationId: appId,
            userId: profile.id,
            eventType: 'EXTRACTION_CONSENT_GRANTED',
            message:
              'User granted explicit consent to extract fields from matched documents for this application.',
          });
        }

        // Re-verify Phase 1 matched documents right before extraction
        const matching = await matchDocumentsForApplication({
          uid: profile.uid,
          userId: profile.id,
          applicationId: appId,
          requiredCategorySlugs:
            detail.requirements.requiredCategorySlugsJson,
          optionalCategorySlugs:
            detail.requirements.optionalCategorySlugsJson,
        });

        if (!matching.allRequiredPresent) {
          await updateApplicationState(profile.uid, appId, {
            status: 'MISSING_DOCUMENTS',
            currentStep: 2,
            lastError:
              'Cannot extract fields while essential required documents are missing.',
          });
          return res.status(400).json({
            error:
              'Required supporting documents are missing from your Document Wallet. Upload them before extracting information.',
            code: 'MISSING_REQUIRED_DOCUMENTS',
            missingRequiredCategories: matching.missingRequiredCategories,
          });
        }

        await updateApplicationState(profile.uid, appId, {
          status: 'INFORMATION_EXTRACTION',
          currentStep: 3,
          lastError: null,
        });

        // Retrieve ONLY the authenticated user's matched documents (strictly owner-scoped)
        const uniqueDocIds = Array.from(
          new Set(matching.matchedDocRecords.map((m) => m.documentId))
        );

        const relevantDocs: SourceDocumentInput[] = [];
        for (const docId of uniqueDocIds) {
          const doc = await getUserDocumentById(profile.uid, docId);
          if (doc) {
            relevantDocs.push({
              id: doc.id,
              title: doc.title,
              originalFilename: doc.originalFilename,
              categorySlug: doc.categorySlug,
              extractedText: doc.extractedText,
              docSummary: doc.docSummary,
            });
          }
        }

        // Respect Phase 1 user consent settings for AI & OCR usage
        const consents = await getUserConsents(profile.id);
        const consentMap = new Map(consents.map((c) => [c.consentType, c.granted]));
        const allowAi =
          consentMap.get('ocr_processing') !== false &&
          consentMap.get('ai_classification') !== false;

        const formFields = detail.requirements
          .formFieldsSchemaJson as CertificateFormFieldDef[];

        const { proposals, usedAi } = await extractInformationFromRelevantDocs({
          relevantDocs,
          formFields,
          allowAi,
        });

        await saveExtractedFieldProposals({
          applicationId: appId,
          userId: profile.id,
          proposals,
        });

        await updateApplicationState(profile.uid, appId, {
          status: 'AWAITING_USER_CONFIRMATION',
          currentStep: 3,
          lastError: null,
        });

        await recordAuditLog({
          applicationId: appId,
          userId: profile.id,
          eventType: 'INFORMATION_EXTRACTED',
          message:
            'Extracted field proposals from matched wallet documents for user review.',
          metadata: {
            sourceDocumentCount: relevantDocs.length,
            proposalCount: proposals.length,
            usedAi,
          },
        });

        const updatedDetail = await getUserApplicationDetail(profile.uid, appId);
        res.json({
          ...updatedDetail,
          requirementMatches: matching.requirementMatches,
          missingRequiredCategories: matching.missingRequiredCategories,
          allRequiredPresent: matching.allRequiredPresent,
          usedAi,
        });
      } catch (error) {
        console.error('Error extracting application fields:', error);
        res.status(500).json({
          error: 'Could not extract information from matched documents.',
          code: 'EXTRACTION_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/confirm-information',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      const rawFields = req.body?.fields;
      if (!Array.isArray(rawFields) || rawFields.length === 0) {
        return res.status(400).json({
          error: 'Please provide at least one field confirmation update.',
          code: 'VALIDATION_ERROR',
        });
      }

      const validActions = new Set([
        'confirm',
        'correct',
        'mark_unknown',
        'manual_entry',
      ]);
      const sanitizedInputs: FieldConfirmationInput[] = [];
      for (const item of rawFields) {
        if (
          !item ||
          typeof item.fieldKey !== 'string' ||
          !validActions.has(item.action)
        ) {
          return res.status(400).json({
            error: 'Invalid field confirmation entry.',
            code: 'VALIDATION_ERROR',
          });
        }
        sanitizedInputs.push({
          fieldKey: item.fieldKey,
          action: item.action,
          value: typeof item.value === 'string' ? item.value : undefined,
        });
      }

      try {
        const profile = req.profile!;
        const detail = await getUserApplicationDetail(profile.uid, appId);
        if (!detail || !detail.requirements) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        if (detail.session.status === 'PAUSED') {
          return res.status(409).json({
            error: 'Resume the application session before confirming fields.',
            code: 'APPLICATION_PAUSED',
          });
        }

        const formFields = detail.requirements
          .formFieldsSchemaJson as CertificateFormFieldDef[];

        let confirmRes;
        try {
          confirmRes = await confirmApplicationFields({
            applicationId: appId,
            userId: profile.id,
            formFields,
            inputs: sanitizedInputs,
          });
        } catch (validationErr) {
          return res.status(400).json({
            error:
              validationErr instanceof Error
                ? validationErr.message
                : 'Invalid field value.',
            code: 'VALIDATION_ERROR',
          });
        }

        const matchCheck = await buildRequirementMatchesReadOnly({
          uid: profile.uid,
          requiredCategorySlugs:
            detail.requirements.requiredCategorySlugsJson,
          optionalCategorySlugs:
            detail.requirements.optionalCategorySlugsJson,
        });

        const nextStatus =
          confirmRes.allRequiredConfirmed && matchCheck.allRequiredPresent
            ? 'READY_FOR_APPLICATION'
            : 'AWAITING_USER_CONFIRMATION';
        const nextStep =
          confirmRes.allRequiredConfirmed && matchCheck.allRequiredPresent
            ? 4
            : 3;

        await updateApplicationState(profile.uid, appId, {
          status: nextStatus,
          currentStep: nextStep,
          lastError: null,
        });

        await recordAuditLog({
          applicationId: appId,
          userId: profile.id,
          eventType: 'FIELD_CONFIRMED',
          message: confirmRes.allRequiredConfirmed
            ? 'All required application fields confirmed by user.'
            : 'Updated field confirmation status for application review.',
          metadata: {
            updatedCount: sanitizedInputs.length,
            allRequiredConfirmed: confirmRes.allRequiredConfirmed,
          },
        });

        const updatedDetail = await getUserApplicationDetail(profile.uid, appId);
        res.json({
          ...updatedDetail,
          ...matchCheck,
          allRequiredConfirmed: confirmRes.allRequiredConfirmed,
          unconfirmedRequiredKeys: confirmRes.unconfirmedRequiredKeys,
        });
      } catch (error) {
        console.error('Error confirming application information:', error);
        res.status(500).json({
          error: 'Could not save field confirmations.',
          code: 'CONFIRM_FIELDS_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/prepare',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const profile = req.profile!;
        const detail = await getUserApplicationDetail(profile.uid, appId);
        if (!detail || !detail.requirements || !detail.certificate) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        if (detail.session.status === 'PAUSED') {
          return res.status(409).json({
            error: 'Application is paused. Resume it before preparing the form.',
            code: 'APPLICATION_PAUSED',
          });
        }

        const matchCheck = await buildRequirementMatchesReadOnly({
          uid: profile.uid,
          requiredCategorySlugs:
            detail.requirements.requiredCategorySlugsJson,
          optionalCategorySlugs:
            detail.requirements.optionalCategorySlugsJson,
        });

        if (!matchCheck.allRequiredPresent) {
          await updateApplicationState(profile.uid, appId, {
            status: 'MISSING_DOCUMENTS',
            currentStep: 2,
          });
          return res.status(400).json({
            error:
              'Essential supporting documents are missing from your Document Wallet.',
            code: 'MISSING_REQUIRED_DOCUMENTS',
            missingRequiredCategories: matchCheck.missingRequiredCategories,
          });
        }

        const formFields = detail.requirements
          .formFieldsSchemaJson as CertificateFormFieldDef[];
        const readiness = validateConfirmedFieldsForPreparation(
          formFields,
          detail.extractedFields
        );

        if (!readiness.ready) {
          return res.status(400).json({
            error:
              'Please review and explicitly confirm every required application field before preparing the application.',
            code: 'UNCONFIRMED_REQUIRED_FIELDS',
            missingFieldKeys: readiness.missingFieldKeys,
          });
        }

        const requestedRaw = req.body?.requestedMode;
        const requestedMode: IntegrationMode =
          typeof requestedRaw === 'string' &&
          VALID_MODES.has(requestedRaw as IntegrationMode)
            ? (requestedRaw as IntegrationMode)
            : 'MODE_C_ASSISTED';

        await updateApplicationState(profile.uid, appId, {
          status: 'APPLICATION_PREPARATION',
          currentStep: 4,
          lastError: null,
        });

        const confirmedMap = new Map(
          detail.extractedFields.map((f) => [f.fieldKey, f])
        );
        const confirmedFields = formFields.map((def) => {
          const row = confirmedMap.get(def.fieldKey);
          return {
            fieldKey: def.fieldKey,
            fieldLabel: def.labelEn,
            confirmedValue: row?.confirmedValue ?? '',
            sourceDocumentTitle: row?.sourceDocumentTitle ?? null,
            portalFieldCompleted: row?.portalFieldCompleted ?? false,
          };
        });

        const prepResult = await executeIntegrationPreparation({
          requestedMode,
          certificateSlug: detail.certificate.slug,
          portalUrl: detail.certificate.portalUrl,
          confirmedFields,
        });

        await updateApplicationState(profile.uid, appId, {
          status: prepResult.nextAppStatus,
          activeIntegrationMode: prepResult.executedMode,
          integrationStatus: prepResult.integrationStatus,
          currentStep: 5,
          lastError: null,
        });

        if (prepResult.fallbackUsed) {
          await recordAuditLog({
            applicationId: appId,
            userId: profile.id,
            eventType: 'MODE_FALLBACK',
            message:
              'External official API / browser automation is not authorized; switched safely to Assisted Application Preparation.',
            metadata: {
              requestedMode,
              executedMode: prepResult.executedMode,
            },
          });
        }

        await recordAuditLog({
          applicationId: appId,
          userId: profile.id,
          eventType: 'APPLICATION_PREPARED',
          message:
            'Prepared verified application payload for citizen handover on official e-Sevai portal.',
          metadata: {
            executedMode: prepResult.executedMode,
            fieldCount: confirmedFields.length,
          },
        });

        const updatedDetail = await getUserApplicationDetail(profile.uid, appId);
        res.json({
          ...updatedDetail,
          ...matchCheck,
          preparation: prepResult,
          capabilities: getIntegrationCapabilities(),
        });
      } catch (error) {
        console.error('Error preparing application:', error);
        res.status(500).json({
          error: 'Unable to prepare application form right now.',
          code: 'APPLICATION_PREPARE_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/assisted-progress',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const profile = req.profile!;
        const detail = await getUserApplicationDetail(profile.uid, appId);
        if (!detail || !detail.requirements) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        if (req.body?.markCompletedByUser === true) {
          const formFields = detail.requirements
            .formFieldsSchemaJson as CertificateFormFieldDef[];
          const readiness = validateConfirmedFieldsForPreparation(
            formFields,
            detail.extractedFields
          );
          if (!readiness.ready) {
            return res.status(400).json({
              error:
                'All required fields must be confirmed before marking this application completed.',
              code: 'UNCONFIRMED_REQUIRED_FIELDS',
            });
          }

          await markApplicationCompletedByUser(profile.uid, appId);
          await recordAuditLog({
            applicationId: appId,
            userId: profile.id,
            eventType: 'COMPLETED_BY_USER',
            message:
              'Citizen confirmed personal submission on the official Tamil Nadu e-Sevai portal.',
          });

          const updated = await getUserApplicationDetail(profile.uid, appId);
          return res.json(updated);
        }

        const fieldKey = req.body?.fieldKey;
        const completed = req.body?.completed;
        if (typeof fieldKey !== 'string' || typeof completed !== 'boolean') {
          return res.status(400).json({
            error: 'Invalid assisted progress payload.',
            code: 'VALIDATION_ERROR',
          });
        }

        const updatedField = await markPortalFieldProgress({
          applicationId: appId,
          userId: profile.id,
          fieldKey,
          completed,
        });

        if (!updatedField) {
          return res.status(404).json({
            error: 'Application field not found.',
            code: 'FIELD_NOT_FOUND',
          });
        }

        await recordAuditLog({
          applicationId: appId,
          userId: profile.id,
          eventType: 'PORTAL_PROGRESS_UPDATED',
          message: completed
            ? `Marked field "${updatedField.fieldLabel}" as entered on official portal.`
            : `Unmarked field "${updatedField.fieldLabel}" on assisted checklist.`,
          metadata: { fieldKey, completed },
        });

        const updatedDetail = await getUserApplicationDetail(profile.uid, appId);
        res.json(updatedDetail);
      } catch (error) {
        console.error('Error updating assisted portal progress:', error);
        res.status(500).json({
          error: 'Could not save assisted checklist progress.',
          code: 'ASSISTED_PROGRESS_ERROR',
        });
      }
    }
  );

  router.get(
    '/applications/:id/progress',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const session = await getOwnedApplicationSession(
          req.profile!.uid,
          appId
        );
        if (!session) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        const auditLogs = await getAuditLogsForApplication(
          appId,
          req.profile!.id
        );
        res.json({
          applicationId: session.id,
          status: session.status,
          currentStep: session.currentStep,
          activeIntegrationMode: session.activeIntegrationMode,
          integrationStatus: session.integrationStatus,
          userConfirmedSubmitted: session.userConfirmedSubmitted,
          auditLogs,
        });
      } catch (error) {
        console.error('Error fetching application progress:', error);
        res.status(500).json({
          error: 'Unable to fetch application progress.',
          code: 'PROGRESS_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/pause',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const paused = await pauseApplicationSession(req.profile!.uid, appId);
        if (!paused) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        await recordAuditLog({
          applicationId: appId,
          userId: req.profile!.id,
          eventType: 'APPLICATION_PAUSED',
          message: 'Application session paused by user with progress preserved.',
        });

        const detail = await getUserApplicationDetail(req.profile!.uid, appId);
        res.json(detail);
      } catch (error) {
        console.error('Error pausing application:', error);
        res.status(500).json({
          error: 'Unable to pause application session.',
          code: 'PAUSE_ERROR',
        });
      }
    }
  );

  router.post(
    '/applications/:id/resume',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const resumed = await resumeApplicationSession(req.profile!.uid, appId);
        if (!resumed) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }

        await recordAuditLog({
          applicationId: appId,
          userId: req.profile!.id,
          eventType: 'APPLICATION_RESUMED',
          message: 'Application session resumed by user.',
        });

        const detail = await getUserApplicationDetail(req.profile!.uid, appId);
        res.json(detail);
      } catch (error) {
        console.error('Error resuming application:', error);
        res.status(500).json({
          error: 'Unable to resume application session.',
          code: 'RESUME_ERROR',
        });
      }
    }
  );

  router.delete(
    '/applications/:id',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const appId = Number(req.params.id);
      if (!Number.isInteger(appId) || appId <= 0) {
        return res.status(400).json({
          error: 'Invalid application ID.',
          code: 'INVALID_ID',
        });
      }

      try {
        const deleted = await deleteApplicationSession(req.profile!.uid, appId);
        if (!deleted) {
          return res.status(404).json({
            error: 'Application session not found or access denied.',
            code: 'APPLICATION_NOT_FOUND',
          });
        }
        res.json({
          deletedId: deleted.id,
          message: 'Application session removed.',
        });
      } catch (error) {
        console.error('Error deleting application:', error);
        res.status(500).json({
          error: 'Could not delete application session.',
          code: 'DELETE_APPLICATION_ERROR',
        });
      }
    }
  );

  return router;
}
