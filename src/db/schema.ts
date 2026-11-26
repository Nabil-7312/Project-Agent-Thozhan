import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ==========================================
// PHASE 1 TABLES (Smart Document Vault)
// ==========================================

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  district: text('district').notNull().default('Chennai'),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  storageQuotaBytes: integer('storage_quota_bytes').notNull().default(52428800),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documentCategories = pgTable('document_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameTa: text('name_ta').notNull(),
  description: text('description').notNull(),
  acceptedExamples: text('accepted_examples').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => userProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid').notNull(),
  categoryId: integer('category_id').references(() => documentCategories.id),
  title: text('title').notNull(),
  originalFilename: text('original_filename').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  storageKey: text('storage_key').notNull().unique(),
  checksumSha256: text('checksum_sha256').notNull(),
  verificationStatus: text('verification_status').notNull().default('pending'),
  docSummary: text('doc_summary'),
  aiNotes: text('ai_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documentProcessingStatuses = pgTable('document_processing_statuses', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  userId: integer('user_id')
    .references(() => userProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  stage: text('stage').notNull().default('uploaded'),
  ocrProvider: text('ocr_provider').notNull().default('local-heuristic'),
  extractedText: text('extracted_text'),
  detectedCategorySlug: text('detected_category_slug'),
  confidenceScore: integer('confidence_score'),
  errorMessage: text('error_message'),
  processedAt: timestamp('processed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userConsentRecords = pgTable(
  'user_consent_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => userProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    consentType: text('consent_type').notNull(),
    granted: boolean('granted').notNull().default(true),
    policyVersion: text('policy_version').notNull().default('v1.0-phase1'),
    userAgent: text('user_agent'),
    grantedAt: timestamp('granted_at').defaultNow().notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_consent_type_idx').on(table.userId, table.consentType),
  ]
);

// ==========================================
// PHASE 2 TABLES (e-Sevai Application Assist)
// ==========================================

export interface CertificateFormFieldDef {
  fieldKey: string;
  labelEn: string;
  labelTa: string;
  required: boolean;
  inputType: 'text' | 'date' | 'select' | 'textarea';
  sourceCategorySlugs: string[];
  helpText: string;
  needsConfirmationNote?: string;
}

export interface ConflictCandidate {
  value: string;
  documentId: number;
  documentTitle: string;
}

export const certificateServices = pgTable('certificate_services', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameTa: text('name_ta').notNull(),
  department: text('department').notNull(),
  description: text('description').notNull(),
  eligibilityNotes: text('eligibility_notes').notNull(),
  portalUrl: text('portal_url').notNull(),
  requirementSource: text('requirement_source').notNull(),
  lastVerifiedDate: text('last_verified_date').notNull(),
  integrationAvailability: text('integration_availability')
    .notNull()
    .default('ASSISTED_MODE_ONLY'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const certificateRequirements = pgTable('certificate_requirements', {
  id: serial('id').primaryKey(),
  certificateId: integer('certificate_id')
    .references(() => certificateServices.id, { onDelete: 'cascade' })
    .notNull(),
  version: text('version').notNull().default('v1.0'),
  requiredCategorySlugsJson: jsonb('required_category_slugs_json')
    .$type<string[]>()
    .notNull(),
  optionalCategorySlugsJson: jsonb('optional_category_slugs_json')
    .$type<string[]>()
    .notNull(),
  formFieldsSchemaJson: jsonb('form_fields_schema_json')
    .$type<CertificateFormFieldDef[]>()
    .notNull(),
  verificationNotes: text('verification_notes').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applicationSessions = pgTable('application_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => userProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  ownerUid: text('owner_uid').notNull(),
  certificateId: integer('certificate_id')
    .references(() => certificateServices.id)
    .notNull(),
  requirementVersion: text('requirement_version').notNull().default('v1.0'),
  status: text('status').notNull().default('DRAFT'),
  activeIntegrationMode: text('active_integration_mode')
    .notNull()
    .default('MODE_C_ASSISTED'),
  integrationStatus: text('integration_status')
    .notNull()
    .default('ASSISTED_MODE_ONLY'),
  extractionConsentGranted: boolean('extraction_consent_granted')
    .notNull()
    .default(false),
  currentStep: integer('current_step').notNull().default(1),
  lastError: text('last_error'),
  pausedFromStatus: text('paused_from_status'),
  userConfirmedSubmitted: boolean('user_confirmed_submitted')
    .notNull()
    .default(false),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applicationDocuments = pgTable('application_documents', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .references(() => applicationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => userProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  requiredCategorySlug: text('required_category_slug').notNull(),
  matchStatus: text('match_status').notNull().default('available'),
  selectedForExtraction: boolean('selected_for_extraction').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applicationExtractedFields = pgTable(
  'application_extracted_fields',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .references(() => applicationSessions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => userProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    fieldKey: text('field_key').notNull(),
    fieldLabel: text('field_label').notNull(),
    extractedValue: text('extracted_value'),
    confirmedValue: text('confirmed_value'),
    sourceDocumentId: integer('source_document_id').references(() => documents.id, {
      onDelete: 'set null',
    }),
    sourceDocumentTitle: text('source_document_title'),
    extractionStatus: text('extraction_status').notNull().default('missing'),
    confirmationStatus: text('confirmation_status')
      .notNull()
      .default('awaiting_confirmation'),
    confidenceScore: integer('confidence_score'),
    conflictCandidatesJson: jsonb('conflict_candidates_json').$type<
      ConflictCandidate[]
    >(),
    portalFieldCompleted: boolean('portal_field_completed')
      .notNull()
      .default(false),
    confirmedAt: timestamp('confirmed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('app_field_unique_idx').on(table.applicationId, table.fieldKey),
  ]
);

export const applicationAuditLogs = pgTable('application_audit_logs', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .references(() => applicationSessions.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => userProfiles.id, { onDelete: 'cascade' })
    .notNull(),
  eventType: text('event_type').notNull(),
  message: text('message').notNull(),
  metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==========================================
// RELATIONS
// ==========================================

export const userProfilesRelations = relations(userProfiles, ({ many }) => ({
  documents: many(documents),
  consents: many(userConsentRecords),
  processingStatuses: many(documentProcessingStatuses),
  applications: many(applicationSessions),
}));

export const documentCategoriesRelations = relations(
  documentCategories,
  ({ many }) => ({
    documents: many(documents),
  })
);

export const documentsRelations = relations(documents, ({ one }) => ({
  owner: one(userProfiles, {
    fields: [documents.userId],
    references: [userProfiles.id],
  }),
  category: one(documentCategories, {
    fields: [documents.categoryId],
    references: [documentCategories.id],
  }),
  processingStatus: one(documentProcessingStatuses, {
    fields: [documents.id],
    references: [documentProcessingStatuses.documentId],
  }),
}));

export const documentProcessingStatusesRelations = relations(
  documentProcessingStatuses,
  ({ one }) => ({
    document: one(documents, {
      fields: [documentProcessingStatuses.documentId],
      references: [documents.id],
    }),
    owner: one(userProfiles, {
      fields: [documentProcessingStatuses.userId],
      references: [userProfiles.id],
    }),
  })
);

export const userConsentRecordsRelations = relations(
  userConsentRecords,
  ({ one }) => ({
    user: one(userProfiles, {
      fields: [userConsentRecords.userId],
      references: [userProfiles.id],
    }),
  })
);

export const certificateServicesRelations = relations(
  certificateServices,
  ({ many }) => ({
    requirements: many(certificateRequirements),
    applications: many(applicationSessions),
  })
);

export const certificateRequirementsRelations = relations(
  certificateRequirements,
  ({ one }) => ({
    certificate: one(certificateServices, {
      fields: [certificateRequirements.certificateId],
      references: [certificateServices.id],
    }),
  })
);

export const applicationSessionsRelations = relations(
  applicationSessions,
  ({ one, many }) => ({
    owner: one(userProfiles, {
      fields: [applicationSessions.userId],
      references: [userProfiles.id],
    }),
    certificate: one(certificateServices, {
      fields: [applicationSessions.certificateId],
      references: [certificateServices.id],
    }),
    matchedDocuments: many(applicationDocuments),
    extractedFields: many(applicationExtractedFields),
    auditLogs: many(applicationAuditLogs),
  })
);

export const applicationDocumentsRelations = relations(
  applicationDocuments,
  ({ one }) => ({
    application: one(applicationSessions, {
      fields: [applicationDocuments.applicationId],
      references: [applicationSessions.id],
    }),
    document: one(documents, {
      fields: [applicationDocuments.documentId],
      references: [documents.id],
    }),
  })
);

export const applicationExtractedFieldsRelations = relations(
  applicationExtractedFields,
  ({ one }) => ({
    application: one(applicationSessions, {
      fields: [applicationExtractedFields.applicationId],
      references: [applicationSessions.id],
    }),
    sourceDocument: one(documents, {
      fields: [applicationExtractedFields.sourceDocumentId],
      references: [documents.id],
    }),
  })
);

export const applicationAuditLogsRelations = relations(
  applicationAuditLogs,
  ({ one }) => ({
    application: one(applicationSessions, {
      fields: [applicationAuditLogs.applicationId],
      references: [applicationSessions.id],
    }),
  })
);
