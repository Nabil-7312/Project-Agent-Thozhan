import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  applicationAuditLogs,
  applicationDocuments,
  applicationExtractedFields,
  applicationSessions,
  certificateRequirements,
  certificateServices,
  documentCategories,
  documents,
  type CertificateFormFieldDef,
  type ConflictCandidate,
} from '../../db/schema.ts';
import type { ExtractedFieldProposal } from './extraction.ts';

export type ApplicationStatus =
  | 'DRAFT'
  | 'DOCUMENT_CHECK'
  | 'MISSING_DOCUMENTS'
  | 'INFORMATION_EXTRACTION'
  | 'AWAITING_USER_CONFIRMATION'
  | 'READY_FOR_APPLICATION'
  | 'APPLICATION_PREPARATION'
  | 'AWAITING_USER_ACTION'
  | 'PAUSED'
  | 'FAILED'
  | 'COMPLETED_BY_USER';

export async function recordAuditLog(params: {
  applicationId: number;
  userId: number;
  eventType: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(applicationAuditLogs).values({
      applicationId: params.applicationId,
      userId: params.userId,
      eventType: params.eventType,
      message: params.message,
      metadataJson: params.metadata ?? null,
    });
  } catch (error) {
    console.error('Failed to record Phase 2 audit log:', error);
  }
}

export async function createApplicationSession(params: {
  userId: number;
  ownerUid: string;
  certificateId: number;
  requirementVersion: string;
  activeIntegrationMode: string;
  integrationStatus: string;
}) {
  const rows = await db
    .insert(applicationSessions)
    .values({
      userId: params.userId,
      ownerUid: params.ownerUid,
      certificateId: params.certificateId,
      requirementVersion: params.requirementVersion,
      status: 'DRAFT',
      activeIntegrationMode: params.activeIntegrationMode,
      integrationStatus: params.integrationStatus,
      extractionConsentGranted: false,
      currentStep: 1,
    })
    .returning();

  const created = rows[0];
  await recordAuditLog({
    applicationId: created.id,
    userId: params.userId,
    eventType: 'APPLICATION_CREATED',
    message: 'Started a new e-Sevai certificate preparation session.',
    metadata: {
      certificateId: params.certificateId,
      requirementVersion: params.requirementVersion,
    },
  });

  return created;
}

export async function getOwnedApplicationSession(uid: string, applicationId: number) {
  const rows = await db
    .select()
    .from(applicationSessions)
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listUserApplications(uid: string) {
  const sessions = await db
    .select({
      id: applicationSessions.id,
      userId: applicationSessions.userId,
      ownerUid: applicationSessions.ownerUid,
      certificateId: applicationSessions.certificateId,
      requirementVersion: applicationSessions.requirementVersion,
      status: applicationSessions.status,
      activeIntegrationMode: applicationSessions.activeIntegrationMode,
      integrationStatus: applicationSessions.integrationStatus,
      extractionConsentGranted: applicationSessions.extractionConsentGranted,
      currentStep: applicationSessions.currentStep,
      lastError: applicationSessions.lastError,
      pausedFromStatus: applicationSessions.pausedFromStatus,
      userConfirmedSubmitted: applicationSessions.userConfirmedSubmitted,
      completedAt: applicationSessions.completedAt,
      createdAt: applicationSessions.createdAt,
      updatedAt: applicationSessions.updatedAt,
      certificateSlug: certificateServices.slug,
      certificateNameEn: certificateServices.nameEn,
      certificateNameTa: certificateServices.nameTa,
      department: certificateServices.department,
    })
    .from(applicationSessions)
    .innerJoin(
      certificateServices,
      eq(applicationSessions.certificateId, certificateServices.id)
    )
    .where(eq(applicationSessions.ownerUid, uid))
    .orderBy(desc(applicationSessions.updatedAt));

  return sessions;
}

export async function getUserApplicationDetail(uid: string, applicationId: number) {
  const session = await getOwnedApplicationSession(uid, applicationId);
  if (!session) return null;

  const [certRows, reqRows, matchedRows, fieldRows, auditRows] = await Promise.all([
    db
      .select()
      .from(certificateServices)
      .where(eq(certificateServices.id, session.certificateId))
      .limit(1),
    db
      .select()
      .from(certificateRequirements)
      .where(eq(certificateRequirements.certificateId, session.certificateId))
      .limit(1),
    db
      .select({
        id: applicationDocuments.id,
        documentId: applicationDocuments.documentId,
        requiredCategorySlug: applicationDocuments.requiredCategorySlug,
        matchStatus: applicationDocuments.matchStatus,
        selectedForExtraction: applicationDocuments.selectedForExtraction,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        verificationStatus: documents.verificationStatus,
        categorySlug: documentCategories.slug,
        categoryNameEn: documentCategories.nameEn,
        createdAt: documents.createdAt,
      })
      .from(applicationDocuments)
      .innerJoin(documents, eq(applicationDocuments.documentId, documents.id))
      .leftJoin(
        documentCategories,
        eq(documents.categoryId, documentCategories.id)
      )
      .where(
        and(
          eq(applicationDocuments.applicationId, session.id),
          eq(documents.ownerUid, uid)
        )
      ),
    db
      .select()
      .from(applicationExtractedFields)
      .where(
        and(
          eq(applicationExtractedFields.applicationId, session.id),
          eq(applicationExtractedFields.userId, session.userId)
        )
      )
      .orderBy(applicationExtractedFields.id),
    db
      .select({
        id: applicationAuditLogs.id,
        eventType: applicationAuditLogs.eventType,
        message: applicationAuditLogs.message,
        metadataJson: applicationAuditLogs.metadataJson,
        createdAt: applicationAuditLogs.createdAt,
      })
      .from(applicationAuditLogs)
      .where(
        and(
          eq(applicationAuditLogs.applicationId, session.id),
          eq(applicationAuditLogs.userId, session.userId)
        )
      )
      .orderBy(desc(applicationAuditLogs.createdAt))
      .limit(30),
  ]);

  return {
    session,
    certificate: certRows[0] ?? null,
    requirements: reqRows[0] ?? null,
    matchedDocuments: matchedRows,
    extractedFields: fieldRows,
    auditLogs: auditRows,
  };
}

export async function updateApplicationState(
  uid: string,
  applicationId: number,
  updates: Partial<{
    status: ApplicationStatus;
    activeIntegrationMode: string;
    integrationStatus: string;
    extractionConsentGranted: boolean;
    currentStep: number;
    lastError: string | null;
    pausedFromStatus: string | null;
    userConfirmedSubmitted: boolean;
    completedAt: Date | null;
  }>
) {
  const rows = await db
    .update(applicationSessions)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .returning();

  return rows[0] ?? null;
}

export async function saveExtractedFieldProposals(params: {
  applicationId: number;
  userId: number;
  proposals: ExtractedFieldProposal[];
}) {
  const { applicationId, userId, proposals } = params;

  const existingRows = await db
    .select()
    .from(applicationExtractedFields)
    .where(
      and(
        eq(applicationExtractedFields.applicationId, applicationId),
        eq(applicationExtractedFields.userId, userId)
      )
    );

  const existingByKey = new Map(existingRows.map((r) => [r.fieldKey, r]));
  const now = new Date();

  for (const proposal of proposals) {
    const existing = existingByKey.get(proposal.fieldKey);
    const alreadyConfirmed =
      existing &&
      (existing.confirmationStatus === 'confirmed' ||
        existing.confirmationStatus === 'corrected');

    if (existing) {
      await db
        .update(applicationExtractedFields)
        .set({
          fieldLabel: proposal.fieldLabel,
          extractedValue: proposal.extractedValue,
          sourceDocumentId: proposal.sourceDocumentId,
          sourceDocumentTitle: proposal.sourceDocumentTitle,
          extractionStatus: proposal.extractionStatus,
          confidenceScore: proposal.confidenceScore,
          conflictCandidatesJson: proposal.conflictCandidates,
          // Preserve confirmedValue and confirmationStatus if the user already confirmed/corrected it
          ...(alreadyConfirmed
            ? {}
            : {
                confirmationStatus: 'awaiting_confirmation',
              }),
          updatedAt: now,
        })
        .where(eq(applicationExtractedFields.id, existing.id));
    } else {
      await db.insert(applicationExtractedFields).values({
        applicationId,
        userId,
        fieldKey: proposal.fieldKey,
        fieldLabel: proposal.fieldLabel,
        extractedValue: proposal.extractedValue,
        confirmedValue: null,
        sourceDocumentId: proposal.sourceDocumentId,
        sourceDocumentTitle: proposal.sourceDocumentTitle,
        extractionStatus: proposal.extractionStatus,
        confirmationStatus: 'awaiting_confirmation',
        confidenceScore: proposal.confidenceScore,
        conflictCandidatesJson: proposal.conflictCandidates,
        portalFieldCompleted: false,
      });
    }
  }
}

export interface FieldConfirmationInput {
  fieldKey: string;
  action: 'confirm' | 'correct' | 'mark_unknown' | 'manual_entry';
  value?: string;
}

export async function confirmApplicationFields(params: {
  applicationId: number;
  userId: number;
  formFields: CertificateFormFieldDef[];
  inputs: FieldConfirmationInput[];
}) {
  const { applicationId, userId, formFields, inputs } = params;
  const fieldDefMap = new Map(formFields.map((f) => [f.fieldKey, f]));

  const existingRows = await db
    .select()
    .from(applicationExtractedFields)
    .where(
      and(
        eq(applicationExtractedFields.applicationId, applicationId),
        eq(applicationExtractedFields.userId, userId)
      )
    );
  const existingMap = new Map(existingRows.map((r) => [r.fieldKey, r]));
  const now = new Date();

  for (const input of inputs) {
    const def = fieldDefMap.get(input.fieldKey);
    if (!def) continue;

    const existing = existingMap.get(input.fieldKey);
    const trimmedValue =
      typeof input.value === 'string' ? input.value.trim().slice(0, 300) : '';

    if (input.action === 'mark_unknown') {
      if (existing) {
        await db
          .update(applicationExtractedFields)
          .set({
            confirmedValue: null,
            confirmationStatus: 'marked_unknown',
            confirmedAt: null,
            portalFieldCompleted: false,
            updatedAt: now,
          })
          .where(eq(applicationExtractedFields.id, existing.id));
      } else {
        await db.insert(applicationExtractedFields).values({
          applicationId,
          userId,
          fieldKey: def.fieldKey,
          fieldLabel: def.labelEn,
          extractedValue: null,
          confirmedValue: null,
          extractionStatus: 'missing',
          confirmationStatus: 'marked_unknown',
          portalFieldCompleted: false,
        });
      }
      continue;
    }

    const candidateValue =
      input.action === 'confirm'
        ? trimmedValue || (existing?.extractedValue?.trim() ?? '')
        : trimmedValue;

    if (!candidateValue) {
      throw new Error(
        `Please enter or select a value before confirming "${def.labelEn}".`
      );
    }

    const nextConfirmationStatus =
      input.action === 'confirm' ? 'confirmed' : 'corrected';

    if (existing) {
      await db
        .update(applicationExtractedFields)
        .set({
          confirmedValue: candidateValue,
          confirmationStatus: nextConfirmationStatus,
          confirmedAt: now,
          updatedAt: now,
        })
        .where(eq(applicationExtractedFields.id, existing.id));
    } else {
      await db.insert(applicationExtractedFields).values({
        applicationId,
        userId,
        fieldKey: def.fieldKey,
        fieldLabel: def.labelEn,
        extractedValue: null,
        confirmedValue: candidateValue,
        sourceDocumentId: null,
        sourceDocumentTitle: null,
        extractionStatus: 'missing',
        confirmationStatus: nextConfirmationStatus,
        confirmedAt: now,
        portalFieldCompleted: false,
      });
    }
  }

  const updatedFields = await db
    .select()
    .from(applicationExtractedFields)
    .where(
      and(
        eq(applicationExtractedFields.applicationId, applicationId),
        eq(applicationExtractedFields.userId, userId)
      )
    )
    .orderBy(applicationExtractedFields.id);

  const byKey = new Map(updatedFields.map((f) => [f.fieldKey, f]));
  const unconfirmedRequiredKeys = formFields
    .filter((def) => {
      if (!def.required) return false;
      const row = byKey.get(def.fieldKey);
      if (!row) return true;
      const isConfirmed =
        row.confirmationStatus === 'confirmed' ||
        row.confirmationStatus === 'corrected';
      return !isConfirmed || !row.confirmedValue || row.confirmedValue.trim().length === 0;
    })
    .map((def) => def.fieldKey);

  return {
    fields: updatedFields,
    allRequiredConfirmed: unconfirmedRequiredKeys.length === 0,
    unconfirmedRequiredKeys,
  };
}

export async function markPortalFieldProgress(params: {
  applicationId: number;
  userId: number;
  fieldKey: string;
  completed: boolean;
}) {
  const rows = await db
    .update(applicationExtractedFields)
    .set({
      portalFieldCompleted: params.completed,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(applicationExtractedFields.applicationId, params.applicationId),
        eq(applicationExtractedFields.userId, params.userId),
        eq(applicationExtractedFields.fieldKey, params.fieldKey)
      )
    )
    .returning();

  return rows[0] ?? null;
}

export async function markApplicationCompletedByUser(
  uid: string,
  applicationId: number
) {
  const now = new Date();
  const rows = await db
    .update(applicationSessions)
    .set({
      status: 'COMPLETED_BY_USER',
      userConfirmedSubmitted: true,
      completedAt: now,
      currentStep: 5,
      updatedAt: now,
    })
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .returning();
  return rows[0] ?? null;
}

export async function pauseApplicationSession(uid: string, applicationId: number) {
  const existing = await getOwnedApplicationSession(uid, applicationId);
  if (!existing) return null;
  if (existing.status === 'PAUSED' || existing.status === 'COMPLETED_BY_USER') {
    return existing;
  }

  const rows = await db
    .update(applicationSessions)
    .set({
      pausedFromStatus: existing.status,
      status: 'PAUSED',
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .returning();
  return rows[0] ?? null;
}

export async function resumeApplicationSession(uid: string, applicationId: number) {
  const existing = await getOwnedApplicationSession(uid, applicationId);
  if (!existing) return null;
  if (existing.status !== 'PAUSED') return existing;

  const restoredStatus = existing.pausedFromStatus || 'DOCUMENT_CHECK';
  const rows = await db
    .update(applicationSessions)
    .set({
      status: restoredStatus,
      pausedFromStatus: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .returning();
  return rows[0] ?? null;
}

export async function deleteApplicationSession(uid: string, applicationId: number) {
  const rows = await db
    .delete(applicationSessions)
    .where(
      and(
        eq(applicationSessions.id, applicationId),
        eq(applicationSessions.ownerUid, uid)
      )
    )
    .returning({ id: applicationSessions.id });
  return rows[0] ?? null;
}

export async function getMatchedDocumentIds(applicationId: number, userId: number) {
  const rows = await db
    .select({
      documentId: applicationDocuments.documentId,
      selectedForExtraction: applicationDocuments.selectedForExtraction,
    })
    .from(applicationDocuments)
    .where(
      and(
        eq(applicationDocuments.applicationId, applicationId),
        eq(applicationDocuments.userId, userId)
      )
    );
  return rows.filter((r) => r.selectedForExtraction).map((r) => r.documentId);
}

export async function getAuditLogsForApplication(
  applicationId: number,
  userId: number
) {
  return await db
    .select({
      id: applicationAuditLogs.id,
      eventType: applicationAuditLogs.eventType,
      message: applicationAuditLogs.message,
      metadataJson: applicationAuditLogs.metadataJson,
      createdAt: applicationAuditLogs.createdAt,
    })
    .from(applicationAuditLogs)
    .where(
      and(
        eq(applicationAuditLogs.applicationId, applicationId),
        eq(applicationAuditLogs.userId, userId)
      )
    )
    .orderBy(desc(applicationAuditLogs.createdAt))
    .limit(40);
}

export function validateConfirmedFieldsForPreparation(
  formFields: CertificateFormFieldDef[],
  extractedFields: Array<{
    fieldKey: string;
    confirmationStatus: string;
    confirmedValue: string | null;
  }>
) {
  const map = new Map(extractedFields.map((f) => [f.fieldKey, f]));
  const missingFieldKeys: string[] = [];

  for (const def of formFields) {
    if (!def.required) continue;
    const row = map.get(def.fieldKey);
    const isConfirmed =
      row &&
      (row.confirmationStatus === 'confirmed' ||
        row.confirmationStatus === 'corrected') &&
      Boolean(row.confirmedValue && row.confirmedValue.trim().length > 0);
    if (!isConfirmed) {
      missingFieldKeys.push(def.fieldKey);
    }
  }

  return {
    ready: missingFieldKeys.length === 0,
    missingFieldKeys,
  };
}

// Re-export unused types helper suppression
export type { ConflictCandidate };
export { inArray };
