export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  district: string;
  preferredLanguage: 'en' | 'ta' | 'bilingual';
  onboardingCompleted: boolean;
  storageQuotaBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentRecord {
  id: number;
  userId: number;
  consentType: 'vault_storage' | 'ocr_processing' | 'ai_classification';
  granted: boolean;
  policyVersion: string;
  grantedAt: string;
  revokedAt: string | null;
}

export interface DocumentCategory {
  id: number;
  slug: string;
  nameEn: string;
  nameTa: string;
  description: string;
  acceptedExamples: string;
  sortOrder: number;
  count?: number;
}

export interface VaultDocument {
  id: number;
  userId: number;
  ownerUid: string;
  categoryId: number | null;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  verificationStatus: 'pending' | 'verified' | 'needs_review';
  docSummary: string | null;
  aiNotes: string | null;
  createdAt: string;
  updatedAt: string;
  categorySlug: string | null;
  categoryNameEn: string | null;
  categoryNameTa: string | null;
  processingStage: string | null;
  ocrProvider: string | null;
  extractedText: string | null;
  detectedCategorySlug: string | null;
  confidenceScore: number | null;
  processedAt: string | null;
}

export interface GuidedStep {
  stepNumber: number;
  categorySlug: string;
  documentTitleEn: string;
  documentTitleTa: string;
  whyRequiredEn: string;
  whyRequiredTa: string;
  acceptedFormats: string;
}

export interface DashboardData {
  summary: {
    totalDocuments: number;
    verifiedDocuments: number;
    pendingDocuments: number;
    storageUsedBytes: number;
    storageQuotaBytes: number;
  };
  categoryBreakdown: DocumentCategory[];
  recentDocuments: Array<{
    id: number;
    title: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    verificationStatus: 'pending' | 'verified' | 'needs_review';
    categorySlug: string | null;
    categoryNameEn: string | null;
    categoryNameTa: string | null;
    processingStage: string | null;
    createdAt: string;
  }>;
  checklist: GuidedStep[];
}

export interface ESevaiRequiredDocGuide {
  labelEn: string;
  labelTa: string;
  categorySlug: string | null;
  mandatory: boolean;
}

export interface ESevaiServiceGuide {
  serviceCode: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  department: string;
  officialPortalUrl: string;
  officialFee: string;
  canRequired: boolean;
  workflowSummary: string;
  eligibility: string[];
  guidelines: string[];
  requiredDocuments: ESevaiRequiredDocGuide[];
  phase2Supported: boolean;
}

export interface AgentGuidanceResponse {
  replyEn: string;
  replyTa: string;
  nextStep: GuidedStep | null;
  completedCount: number;
  totalSteps: number;
  matchedService?: ESevaiServiceGuide | null;
  services?: ESevaiServiceGuide[];
}

export type AppPage =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'agent'
  | 'esevai'
  | 'upload'
  | 'wallet'
  | 'preview'
  | 'settings';

export type IntegrationAvailabilityStatus =
  | 'OFFICIAL_API_AVAILABLE'
  | 'AUTHORIZED_BROWSER_AUTOMATION_AVAILABLE'
  | 'ASSISTED_MODE_ONLY'
  | 'INTEGRATION_UNAVAILABLE'
  | 'TEMPORARILY_UNAVAILABLE';

export type IntegrationMode =
  | 'MODE_A_OFFICIAL_API'
  | 'MODE_B_AUTHORIZED_AUTOMATION'
  | 'MODE_C_ASSISTED';

export interface IntegrationCapabilities {
  status: IntegrationAvailabilityStatus;
  recommendedMode: IntegrationMode;
  officialApi: {
    available: boolean;
    reason: string;
  };
  authorizedAutomation: {
    available: boolean;
    reason: string;
    restrictedActions: string[];
  };
  assistedMode: {
    available: boolean;
    reason: string;
  };
}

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

export interface CertificateService {
  id: number;
  slug: string;
  nameEn: string;
  nameTa: string;
  department: string;
  description: string;
  eligibilityNotes: string;
  portalUrl: string;
  requirementSource: string;
  lastVerifiedDate: string;
  integrationAvailability: IntegrationAvailabilityStatus;
  isActive: boolean;
}

export interface CertificateRequirement {
  id: number;
  certificateId: number;
  version: string;
  requiredCategorySlugsJson: string[];
  optionalCategorySlugsJson: string[];
  formFieldsSchemaJson: CertificateFormFieldDef[];
  verificationNotes: string;
}

export interface CategoryRequirementMatch {
  categorySlug: string;
  categoryNameEn: string;
  categoryNameTa: string;
  isRequired: boolean;
  status: 'available' | 'pending_verification' | 'needs_review' | 'missing';
  matchedDocuments: Array<{
    id: number;
    title: string;
    originalFilename: string;
    verificationStatus: string;
    processingStage: string | null;
    createdAt: string;
  }>;
}

export interface ConflictCandidate {
  value: string;
  documentId: number;
  documentTitle: string;
}

export interface ApplicationExtractedField {
  id: number;
  applicationId: number;
  fieldKey: string;
  fieldLabel: string;
  extractedValue: string | null;
  confirmedValue: string | null;
  sourceDocumentId: number | null;
  sourceDocumentTitle: string | null;
  extractionStatus: 'extracted' | 'uncertain' | 'conflicting' | 'missing';
  confirmationStatus:
    | 'awaiting_confirmation'
    | 'confirmed'
    | 'corrected'
    | 'marked_unknown';
  confidenceScore: number | null;
  conflictCandidatesJson: ConflictCandidate[] | null;
  portalFieldCompleted: boolean;
  confirmedAt: string | null;
}

export interface ApplicationAuditLog {
  id: number;
  eventType: string;
  message: string;
  metadataJson: Record<string, unknown> | null;
  createdAt: string;
}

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

export interface ApplicationSessionSummary {
  id: number;
  certificateId: number;
  requirementVersion: string;
  status: ApplicationStatus;
  activeIntegrationMode: IntegrationMode;
  integrationStatus: IntegrationAvailabilityStatus;
  extractionConsentGranted: boolean;
  currentStep: number;
  lastError: string | null;
  pausedFromStatus: string | null;
  userConfirmedSubmitted: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  certificateSlug: string;
  certificateNameEn: string;
  certificateNameTa: string;
  department: string;
}

export interface PreparationExecutionResult {
  executedMode: IntegrationMode;
  integrationStatus: IntegrationAvailabilityStatus;
  nextAppStatus: 'AWAITING_USER_ACTION' | 'FAILED';
  message: string;
  fallbackUsed: boolean;
  preparedFormPayload: Array<{
    fieldKey: string;
    fieldLabel: string;
    confirmedValue: string;
    sourceDocumentTitle: string | null;
    portalFieldCompleted: boolean;
  }>;
  humanHandoverChecklist: string[];
}

export interface ApplicationSessionDetail {
  session: {
    id: number;
    userId: number;
    ownerUid: string;
    certificateId: number;
    requirementVersion: string;
    status: ApplicationStatus;
    activeIntegrationMode: IntegrationMode;
    integrationStatus: IntegrationAvailabilityStatus;
    extractionConsentGranted: boolean;
    currentStep: number;
    lastError: string | null;
    pausedFromStatus: string | null;
    userConfirmedSubmitted: boolean;
    completedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  certificate: CertificateService | null;
  requirements: CertificateRequirement | null;
  matchedDocuments: Array<{
    id: number;
    documentId: number;
    requiredCategorySlug: string;
    matchStatus: string;
    selectedForExtraction: boolean;
    title: string;
    originalFilename: string;
    mimeType: string;
    verificationStatus: string;
    categorySlug: string | null;
    categoryNameEn: string | null;
    createdAt: string;
  }>;
  extractedFields: ApplicationExtractedField[];
  auditLogs: ApplicationAuditLog[];
  requirementMatches: CategoryRequirementMatch[];
  missingRequiredCategories: string[];
  allRequiredPresent: boolean;
  capabilities?: IntegrationCapabilities;
  preparation?: PreparationExecutionResult;
  usedAi?: boolean;
}

