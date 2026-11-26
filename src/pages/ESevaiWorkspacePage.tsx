import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSearch,
  History,
  Info,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatShortDate } from '../lib/api.ts';
import type {
  ApplicationExtractedField,
  ApplicationSessionDetail,
  ApplicationSessionSummary,
  ApplicationStatus,
  CertificateFormFieldDef,
  CertificateRequirement,
  CertificateService,
  IntegrationCapabilities,
  IntegrationMode,
} from '../types/vault.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

interface ESevaiWorkspacePageProps {
  activeSessionId: number | null;
  onSelectSessionId: (sessionId: number | null) => void;
  onPreviewDocument: (docId: number) => void;
  onUploadMissingDocument: (categorySlug: string) => void;
}

const STEP_LABELS = [
  '1. Certificate',
  '2. Document Check',
  '3. Review Fields',
  '4. Prepare',
  '5. Portal Handover',
];

function formatAppStatusLabel(status: ApplicationStatus): {
  text: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate';
} {
  switch (status) {
    case 'COMPLETED_BY_USER':
      return { text: 'Completed by Citizen', tone: 'emerald' };
    case 'AWAITING_USER_ACTION':
      return { text: 'Ready for Portal Entry', tone: 'emerald' };
    case 'READY_FOR_APPLICATION':
      return { text: 'Confirmed & Ready to Prepare', tone: 'emerald' };
    case 'AWAITING_USER_CONFIRMATION':
      return { text: 'Awaiting Your Field Review', tone: 'amber' };
    case 'MISSING_DOCUMENTS':
      return { text: 'Missing Required Documents', tone: 'red' };
    case 'PAUSED':
      return { text: 'Paused (Progress Saved)', tone: 'slate' };
    case 'FAILED':
      return { text: 'Action Blocked / Retry Needed', tone: 'red' };
    case 'INFORMATION_EXTRACTION':
      return { text: 'Extracting Document Fields', tone: 'amber' };
    case 'APPLICATION_PREPARATION':
      return { text: 'Preparing Application', tone: 'amber' };
    case 'DOCUMENT_CHECK':
      return { text: 'Documents Matched', tone: 'emerald' };
    default:
      return { text: 'Draft Started', tone: 'slate' };
  }
}

function StatusToneText({ status }: { status: ApplicationStatus }) {
  const info = formatAppStatusLabel(status);
  const colorClass =
    info.tone === 'emerald'
      ? 'text-[#047857]'
      : info.tone === 'amber'
      ? 'text-[#B45309]'
      : info.tone === 'red'
      ? 'text-[#DC2626]'
      : 'text-[#415A51]';

  return (
    <span className={`text-xs font-semibold ${colorClass} whitespace-nowrap`}>
      {info.text}
    </span>
  );
}

export function ESevaiWorkspacePage({
  activeSessionId,
  onSelectSessionId,
  onPreviewDocument,
  onUploadMissingDocument,
}: ESevaiWorkspacePageProps) {
  const { profile, getFreshToken } = useAuth();
  const showTamil =
    profile?.preferredLanguage === 'ta' ||
    profile?.preferredLanguage === 'bilingual';

  const [certificates, setCertificates] = useState<CertificateService[]>([]);
  const [capabilities, setCapabilities] =
    useState<IntegrationCapabilities | null>(null);
  const [applications, setApplications] = useState<ApplicationSessionSummary[]>(
    []
  );
  const [detail, setDetail] = useState<ApplicationSessionDetail | null>(null);
  const [previewCertReq, setPreviewCertReq] = useState<{
    certificate: CertificateService;
    requirements: CertificateRequirement | null;
  } | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [consentChecked, setConsentChecked] = useState(false);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [selectedMode, setSelectedMode] =
    useState<IntegrationMode>('MODE_C_ASSISTED');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  const loadCatalogAndSessions = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const [certRes, intRes, appRes] = await Promise.all([
        apiFetch<{ certificates: CertificateService[] }>(
          '/api/certificates',
          null
        ),
        apiFetch<{ capabilities: IntegrationCapabilities }>(
          '/api/integration-status',
          null
        ),
        apiFetch<{ applications: ApplicationSessionSummary[] }>(
          '/api/applications',
          token
        ),
      ]);
      setCertificates(certRes.certificates);
      setCapabilities(intRes.capabilities);
      setApplications(appRes.applications);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not load e-Sevai assistant catalog.'
      );
    } finally {
      setLoadingList(false);
    }
  }, [getFreshToken]);

  const loadApplicationDetail = useCallback(
    async (appId: number) => {
      setLoadingDetail(true);
      setErrorMsg(null);
      try {
        const token = await getFreshToken();
        if (!token) return;
        const data = await apiFetch<ApplicationSessionDetail>(
          `/api/applications/${appId}`,
          token
        );
        setDetail(data);
        setConsentChecked(data.session.extractionConsentGranted);
        if (data.capabilities) {
          setCapabilities(data.capabilities);
        }

        const nextDrafts: Record<string, string> = {};
        const formDefs =
          data.requirements?.formFieldsSchemaJson ?? [];
        const fieldMap = new Map(
          data.extractedFields.map((f) => [f.fieldKey, f])
        );
        for (const def of formDefs) {
          const row = fieldMap.get(def.fieldKey);
          nextDrafts[def.fieldKey] =
            row?.confirmedValue ?? row?.extractedValue ?? '';
        }
        setDraftValues(nextDrafts);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to load application session.'
        );
        onSelectSessionId(null);
        setDetail(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [getFreshToken, onSelectSessionId]
  );

  useEffect(() => {
    loadCatalogAndSessions();
  }, [loadCatalogAndSessions]);

  useEffect(() => {
    if (activeSessionId) {
      loadApplicationDetail(activeSessionId);
    } else {
      setDetail(null);
    }
  }, [activeSessionId, loadApplicationDetail]);

  const handleInspectCertificate = async (certId: number) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        certificate: CertificateService;
        requirements: CertificateRequirement | null;
      }>(`/api/certificates/${certId}/requirements`, null);
      setPreviewCertReq(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load certificate requirements.'
      );
    }
  };

  const handleStartApplication = async (certificateId: number) => {
    setBusyAction(`start-${certificateId}`);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const created = await apiFetch<ApplicationSessionDetail>(
        '/api/applications',
        token,
        {
          method: 'POST',
          body: JSON.stringify({ certificateId }),
        }
      );
      setPreviewCertReq(null);
      await loadCatalogAndSessions();
      onSelectSessionId(created.session.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not start certificate application.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshDocumentCheck = async () => {
    if (!detail) return;
    setBusyAction('match');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/match-documents`,
        token,
        { method: 'POST' }
      );
      setDetail(updated);
      setNoticeMsg(
        updated.allRequiredPresent
          ? 'Phase 1 Document Wallet check passed: all required categories are present.'
          : 'Document check updated. Please upload the missing required documents.'
      );
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to refresh document match.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExtractInformation = async () => {
    if (!detail) return;
    setBusyAction('extract');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/extract-information`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ extractionConsentGranted: consentChecked }),
        }
      );
      setDetail(updated);
      const nextDrafts: Record<string, string> = {};
      const fieldMap = new Map(
        updated.extractedFields.map((f) => [f.fieldKey, f])
      );
      for (const def of updated.requirements?.formFieldsSchemaJson ?? []) {
        const row = fieldMap.get(def.fieldKey);
        nextDrafts[def.fieldKey] =
          row?.confirmedValue ?? row?.extractedValue ?? '';
      }
      setDraftValues(nextDrafts);
      setNoticeMsg(
        'Fields extracted from your matched Phase 1 documents. Please verify and confirm every required field below.'
      );
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to extract document fields.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSingleFieldAction = async (
    fieldKey: string,
    action: 'confirm' | 'correct' | 'mark_unknown' | 'manual_entry'
  ) => {
    if (!detail) return;
    setBusyAction(`field-${fieldKey}`);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const val = draftValues[fieldKey] ?? '';
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/confirm-information`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            fields: [
              {
                fieldKey,
                action,
                value: action === 'mark_unknown' ? undefined : val,
              },
            ],
          }),
        }
      );
      setDetail(updated);
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save field confirmation.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmAllPopulated = async () => {
    if (!detail || !detail.requirements) return;
    const formDefs = detail.requirements.formFieldsSchemaJson;
    const fieldMap = new Map(detail.extractedFields.map((f) => [f.fieldKey, f]));

    const updates: Array<{
      fieldKey: string;
      action: 'confirm' | 'correct' | 'manual_entry';
      value: string;
    }> = [];

    for (const def of formDefs) {
      const val = (draftValues[def.fieldKey] ?? '').trim();
      if (!val) continue;
      const existing = fieldMap.get(def.fieldKey);
      const isModifiedFromExtracted =
        existing?.extractedValue &&
        existing.extractedValue.trim() !== val;

      updates.push({
        fieldKey: def.fieldKey,
        action: existing?.extractedValue
          ? isModifiedFromExtracted
            ? 'correct'
            : 'confirm'
          : 'manual_entry',
        value: val,
      });
    }

    if (updates.length === 0) {
      setErrorMsg('Please enter or review at least one field before confirming.');
      return;
    }

    setBusyAction('confirm-all');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/confirm-information`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ fields: updates }),
        }
      );
      setDetail(updated);
      setNoticeMsg(
        updated.session.status === 'READY_FOR_APPLICATION'
          ? 'All required fields are confirmed. You can now prepare your application checklist.'
          : 'Saved your confirmed values. Complete any remaining required fields to continue.'
      );
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to confirm fields.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrepareApplication = async () => {
    if (!detail) return;
    setBusyAction('prepare');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/prepare`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ requestedMode: selectedMode }),
        }
      );
      setDetail(updated);
      if (updated.preparation?.message) {
        setNoticeMsg(updated.preparation.message);
      }
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to prepare application form.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePortalField = async (
    fieldKey: string,
    completed: boolean
  ) => {
    if (!detail) return;
    setBusyAction(`portal-${fieldKey}`);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/assisted-progress`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ fieldKey, completed }),
        }
      );
      setDetail(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save portal progress.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleMarkCompletedByUser = async () => {
    if (!detail) return;
    setBusyAction('complete');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/assisted-progress`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ markCompletedByUser: true }),
        }
      );
      setDetail(updated);
      setNoticeMsg(
        'Marked as submitted by you. Your audit trail and document links remain saved in your vault.'
      );
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to mark application completed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePauseOrResume = async () => {
    if (!detail) return;
    const isPaused = detail.session.status === 'PAUSED';
    setBusyAction('pause-resume');
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const updated = await apiFetch<ApplicationSessionDetail>(
        `/api/applications/${detail.session.id}/${isPaused ? 'resume' : 'pause'}`,
        token,
        { method: 'POST' }
      );
      setDetail(updated);
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to update session pause state.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteTargetId) return;
    setBusyAction('delete');
    try {
      const token = await getFreshToken();
      if (!token) return;
      await apiFetch(`/api/applications/${deleteTargetId}`, token, {
        method: 'DELETE',
      });
      if (activeSessionId === deleteTargetId) {
        onSelectSessionId(null);
        setDetail(null);
      }
      setDeleteTargetId(null);
      await loadCatalogAndSessions();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete application.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopy = async (fieldKey: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(fieldKey);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === fieldKey ? null : prev));
      }, 1800);
    } catch {
      setErrorMsg('Clipboard copy was blocked by browser permissions.');
    }
  };

  if (loadingList && !detail) {
    return (
      <div className="space-y-6">
        <div className="h-28 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-56 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  // ============================================
  // VIEW A: ACTIVE APPLICATION SESSION WORKSPACE
  // ============================================
  if (activeSessionId && (loadingDetail || detail)) {
    if (loadingDetail && !detail) {
      return (
        <div className="space-y-6">
          <div className="h-20 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
          <div className="h-80 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
        </div>
      );
    }

    if (!detail) return null;

    const {
      session,
      certificate,
      requirements,
      requirementMatches,
      extractedFields,
      auditLogs,
      allRequiredPresent,
    } = detail;

    const formFields: CertificateFormFieldDef[] =
      requirements?.formFieldsSchemaJson ?? [];
    const fieldByKey = new Map<string, ApplicationExtractedField>(
      extractedFields.map((f) => [f.fieldKey, f])
    );

    const requiredFields = formFields.filter((f) => f.required);
    const confirmedRequiredCount = requiredFields.filter((def) => {
      const row = fieldByKey.get(def.fieldKey);
      return (
        row &&
        (row.confirmationStatus === 'confirmed' ||
          row.confirmationStatus === 'corrected') &&
        Boolean(row.confirmedValue && row.confirmedValue.trim().length > 0)
      );
    }).length;
    const allRequiredConfirmed =
      requiredFields.length > 0 &&
      confirmedRequiredCount === requiredFields.length;

    const isPaused = session.status === 'PAUSED';
    const isCompleted = session.status === 'COMPLETED_BY_USER';
    const isPrepared =
      session.status === 'AWAITING_USER_ACTION' || isCompleted;

    const completedPortalCount = formFields.filter(
      (def) => fieldByKey.get(def.fieldKey)?.portalFieldCompleted
    ).length;

    return (
      <div className="space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              onSelectSessionId(null);
              setDetail(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#064E3B] hover:underline underline-offset-4"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            All Certificates & Applications
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isCompleted && (
              <button
                type="button"
                onClick={handlePauseOrResume}
                disabled={busyAction === 'pause-resume'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5] whitespace-nowrap"
              >
                {isPaused ? (
                  <>
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Resume Session
                  </>
                ) : (
                  <>
                    <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Pause & Save
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAuditLog((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#415A51] hover:bg-[#F7FAF8] whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Activity Log ({auditLogs.length})
            </button>

            <button
              type="button"
              onClick={() => setDeleteTargetId(session.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>

        {/* Agent Guidance & Integration Honesty Banner */}
        <section className="rounded-2xl border border-[#D6E5DD] bg-[#064E3B] text-white p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A7F3D0]">
                <span>Application #{session.id}</span>
                <span aria-hidden="true">·</span>
                <span>{certificate?.department}</span>
                <span aria-hidden="true">·</span>
                <span>Req. {session.requirementVersion}</span>
              </div>
              <h1 className="mt-1.5 text-2xl font-bold text-white">
                {certificate?.nameEn}
                {showTamil && certificate?.nameTa
                  ? ` · ${certificate.nameTa}`
                  : ''}
              </h1>
              <p className="mt-2 text-sm text-[#D1FAE5] max-w-3xl leading-relaxed">
                {isPaused
                  ? 'This application is paused. All matched documents and confirmed fields remain saved until you resume.'
                  : !allRequiredPresent
                  ? 'Some required supporting documents are not yet in your Phase 1 Document Wallet. Upload them first so we only extract from verified records.'
                  : extractedFields.length === 0
                  ? 'All required Phase 1 document categories are matched. Review your consent below and extract fields for verification.'
                  : !allRequiredConfirmed
                  ? 'Review each extracted value against its source document, fix any conflicting or missing details, and confirm all required fields.'
                  : !isPrepared
                  ? 'All required fields are confirmed. Prepare your verified Assisted Application checklist below.'
                  : isCompleted
                  ? 'You confirmed submission on the official Tamil Nadu e-Sevai portal. This session is stored as a completed reference.'
                  : 'Your verified application fields are ready. Follow the Assisted Portal Checklist below and complete OTP, payment, and final Submit yourself.'}
              </p>
            </div>

            <div className="rounded-xl bg-[#022C22]/80 border border-white/15 p-4 lg:w-80 shrink-0 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#34D399]">
                Portal Integration Status
              </p>
              <p className="text-xs font-semibold text-white">
                {capabilities?.officialApi.available
                  ? 'Official API Configured'
                  : capabilities?.authorizedAutomation.available
                  ? 'Authorized Browser Automation Active'
                  : 'Assisted Application Mode Active'}
              </p>
              <p className="text-[11px] leading-relaxed text-[#A7F3D0]/90">
                External e-Sevai API & automated browser submission are not enabled without official portal authorization. Citizen OTP, CAPTCHA, payment, and final Submit remain strictly under your control.
              </p>
            </div>
          </div>

          {/* 5-Stage Stepper */}
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {STEP_LABELS.map((label, idx) => {
              const stepNum = idx + 1;
              const isCurrent = session.currentStep === stepNum;
              const isDone = session.currentStep > stepNum || isCompleted;
              return (
                <div
                  key={label}
                  className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2 ${
                    isCurrent
                      ? 'bg-[#059669] text-white'
                      : isDone
                      ? 'bg-white/15 text-[#A7F3D0]'
                      : 'bg-white/5 text-white/60'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Clock3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {noticeMsg && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#064E3B] flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#059669]" aria-hidden="true" />
            <span>{noticeMsg}</span>
          </div>
        )}

        {/* Collapsible Non-PII Audit Log */}
        {showAuditLog && (
          <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-sm font-bold text-[#064E3B]">
                Session Activity & Audit Trail (Non-PII Events Only)
              </h2>
              <StatusToneText status={session.status} />
            </div>
            {auditLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[#627B72]">No events logged yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-[#D6E5DD] max-h-60 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#064E3B]">
                        {log.eventType}
                      </span>
                      <span className="mx-2 text-[#627B72]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#415A51]">{log.message}</span>
                    </div>
                    <span className="text-[#627B72] tabular-nums shrink-0">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* STEP 2: PHASE 1 DOCUMENT WALLET MATCHING */}
        <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#064E3B]">
                Step 2 · Phase 1 Document Wallet Check
              </h2>
              <p className="text-xs text-[#415A51] mt-0.5">
                Matched strictly against your own private vault records. Source:{' '}
                {certificate?.requirementSource} (Verified{' '}
                {certificate?.lastVerifiedDate})
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshDocumentCheck}
              disabled={busyAction === 'match' || isPaused}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  busyAction === 'match' ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              Refresh Document Check
            </button>
          </div>

          {requirements?.verificationNotes && (
            <p className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-3.5 text-xs leading-relaxed text-[#415A51]">
              {requirements.verificationNotes}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {requirementMatches.map((req) => {
              const statusLabel =
                req.status === 'available'
                  ? { text: 'Available (Verified)', cls: 'text-[#047857]' }
                  : req.status === 'pending_verification'
                  ? {
                      text: 'Available (Pending Review)',
                      cls: 'text-[#059669]',
                    }
                  : req.status === 'needs_review'
                  ? { text: 'Needs Review', cls: 'text-[#B45309]' }
                  : { text: 'Missing', cls: 'text-[#DC2626]' };

              return (
                <div
                  key={req.categorySlug}
                  className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#0D241C]">
                          {req.categoryNameEn}
                        </p>
                        {showTamil && req.categoryNameTa && (
                          <p className="text-xs text-[#047857]">
                            {req.categoryNameTa}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-[#627B72] shrink-0">
                        {req.isRequired ? 'Required' : 'Optional'}
                      </span>
                    </div>

                    <p className={`mt-2 text-xs font-semibold ${statusLabel.cls}`}>
                      {statusLabel.text}
                    </p>

                    {req.matchedDocuments.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {req.matchedDocuments.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#D6E5DD] bg-white px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#0D241C] truncate">
                                {doc.title}
                              </p>
                              <p className="text-[11px] text-[#627B72] truncate">
                                {doc.originalFilename} · {doc.verificationStatus}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onPreviewDocument(doc.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#D6E5DD] px-2.5 py-1 text-[11px] font-semibold text-[#064E3B] hover:bg-[#ECFDF5] shrink-0"
                            >
                              <Eye className="w-3 h-3" aria-hidden="true" />
                              Preview
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {req.status === 'missing' && (
                    <button
                      type="button"
                      onClick={() => onUploadMissingDocument(req.categorySlug)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#047857] transition-colors"
                    >
                      <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                      Upload {req.categoryNameEn}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {!allRequiredPresent && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#991B1B]">
                <p className="font-semibold">
                  Application Paused at Document Check
                </p>
                <p className="mt-0.5">
                  Essential required documents are missing from your Phase 1 Document Wallet. Upload the missing category above, then click Refresh Document Check.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* STEP 3: EXPLICIT CONSENT & INFORMATION EXTRACTION + CONFIRMATION */}
        <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#064E3B]">
                Step 3 · Information Extraction & Citizen Review
              </h2>
              <p className="text-xs text-[#415A51] mt-0.5">
                Data is extracted strictly from your matched wallet documents. Confirm, edit, or manually enter missing values before preparing the application.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#064E3B] tabular-nums shrink-0">
              {confirmedRequiredCount} of {requiredFields.length} required fields confirmed
            </span>
          </div>

          {/* Consent & Extract Bar */}
          <div className="rounded-xl border border-[#D6E5DD] bg-[#ECFDF5] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <label className="flex items-start gap-3 text-xs text-[#064E3B] cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                disabled={isPaused || isCompleted}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
              />
              <span>
                <strong>Explicit Extraction Consent:</strong> I authorize Agent Thozhan to extract application details solely from my matched Phase 1 documents above for this {certificate?.nameEn} session, and I will review every field before use.
              </span>
            </label>

            <button
              type="button"
              onClick={handleExtractInformation}
              disabled={
                !consentChecked ||
                !allRequiredPresent ||
                busyAction === 'extract' ||
                isPaused ||
                isCompleted
              }
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {busyAction === 'extract'
                ? 'Extracting...'
                : extractedFields.length > 0
                ? 'Re-extract from Matched Docs'
                : 'Extract Information'}
            </button>
          </div>

          {/* Field-by-Field Review Table / Cards */}
          <div className="space-y-4">
            {formFields.map((def) => {
              const row = fieldByKey.get(def.fieldKey);
              const val = draftValues[def.fieldKey] ?? '';
              const isConfirmed =
                row &&
                (row.confirmationStatus === 'confirmed' ||
                  row.confirmationStatus === 'corrected') &&
                Boolean(row.confirmedValue);
              const isConflicting = row?.extractionStatus === 'conflicting';
              const isUncertain = row?.extractionStatus === 'uncertain';

              return (
                <div
                  key={def.fieldKey}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isConfirmed
                      ? 'border-[#A7F3D0] bg-[#F7FAF8]'
                      : isConflicting
                      ? 'border-[#FCD34D] bg-[#FFFBEB]'
                      : 'border-[#D6E5DD] bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0D241C]">
                        {def.labelEn}
                        {def.required ? (
                          <span className="ml-1 text-[#DC2626]">*</span>
                        ) : (
                          <span className="ml-1.5 text-xs font-normal text-[#627B72]">
                            (Optional)
                          </span>
                        )}
                      </p>
                      {showTamil && (
                        <p className="text-xs text-[#047857]">{def.labelTa}</p>
                      )}
                      <p className="text-xs text-[#627B72] mt-0.5">
                        {def.helpText}
                      </p>
                    </div>

                    <div className="text-right text-xs shrink-0">
                      {isConfirmed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#047857]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {row?.confirmationStatus === 'corrected'
                            ? 'Edited & Confirmed'
                            : 'Confirmed'}
                        </span>
                      ) : row?.confirmationStatus === 'marked_unknown' ? (
                        <span className="font-medium text-[#627B72]">
                          Marked Unknown
                        </span>
                      ) : (
                        <span className="font-semibold text-[#B45309]">
                          Needs Confirmation
                        </span>
                      )}

                      <p className="mt-0.5 text-[11px] text-[#627B72]">
                        {row?.sourceDocumentTitle
                          ? `Source: ${row.sourceDocumentTitle}`
                          : 'No document source matched · Manual entry'}
                      </p>
                    </div>
                  </div>

                  {def.needsConfirmationNote && (
                    <p className="text-[11px] text-[#92400E] bg-[#FEF3C7]/60 rounded-lg px-3 py-1.5">
                      {def.needsConfirmationNote}
                    </p>
                  )}

                  {isUncertain && (
                    <p className="text-[11px] text-[#92400E]">
                      Low OCR confidence ({row?.confidenceScore ?? 50}%). Please double-check against your original document.
                    </p>
                  )}

                  {/* Conflict Candidates Picker */}
                  {isConflicting &&
                    row?.conflictCandidatesJson &&
                    row.conflictCandidatesJson.length > 1 && (
                      <div className="rounded-lg border border-[#FCD34D] bg-white p-3 space-y-2">
                        <p className="text-xs font-semibold text-[#92400E]">
                          Conflicting values detected across your documents — choose the accurate one:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {row.conflictCandidatesJson.map((cand, idx) => (
                            <button
                              key={`${cand.documentId}-${idx}`}
                              type="button"
                              disabled={isPaused || isCompleted}
                              onClick={() =>
                                setDraftValues((prev) => ({
                                  ...prev,
                                  [def.fieldKey]: cand.value,
                                }))
                              }
                              className={`rounded-lg border px-3 py-1.5 text-xs text-left transition-colors ${
                                val === cand.value
                                  ? 'border-[#059669] bg-[#ECFDF5] font-semibold text-[#064E3B]'
                                  : 'border-[#D6E5DD] bg-[#F7FAF8] text-[#415A51] hover:border-[#059669]'
                              }`}
                            >
                              <span className="block">{cand.value}</span>
                              <span className="block text-[10px] text-[#627B72]">
                                From {cand.documentTitle}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    {def.inputType === 'textarea' ? (
                      <textarea
                        rows={2}
                        value={val}
                        disabled={isPaused || isCompleted}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [def.fieldKey]: e.target.value,
                          }))
                        }
                        placeholder={`Enter ${def.labelEn} manually or review extracted value`}
                        className="flex-1 rounded-lg border border-[#D6E5DD] bg-white px-3 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none disabled:bg-[#F7FAF8]"
                      />
                    ) : (
                      <input
                        type="text"
                        value={val}
                        disabled={isPaused || isCompleted}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [def.fieldKey]: e.target.value,
                          }))
                        }
                        placeholder={`Enter ${def.labelEn} manually or review extracted value`}
                        className="flex-1 rounded-lg border border-[#D6E5DD] bg-white px-3 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none disabled:bg-[#F7FAF8]"
                      />
                    )}

                    {!isCompleted && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={
                            isPaused ||
                            !val.trim() ||
                            busyAction === `field-${def.fieldKey}`
                          }
                          onClick={() => {
                            const modified =
                              row?.extractedValue &&
                              row.extractedValue.trim() !== val.trim();
                            handleSingleFieldAction(
                              def.fieldKey,
                              row?.extractedValue
                                ? modified
                                  ? 'correct'
                                  : 'confirm'
                                : 'manual_entry'
                            );
                          }}
                          className="rounded-lg bg-[#064E3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#022C22] disabled:opacity-50 whitespace-nowrap"
                        >
                          {row?.extractedValue
                            ? row.extractedValue.trim() !== val.trim()
                              ? 'Save Correction'
                              : 'Confirm'
                            : 'Save Manual Entry'}
                        </button>

                        {!def.required && (
                          <button
                            type="button"
                            disabled={
                              isPaused || busyAction === `field-${def.fieldKey}`
                            }
                            onClick={() =>
                              handleSingleFieldAction(
                                def.fieldKey,
                                'mark_unknown'
                              )
                            }
                            className="rounded-lg border border-[#D6E5DD] bg-white px-3 py-2 text-xs font-medium text-[#415A51] hover:bg-[#F7FAF8] whitespace-nowrap"
                          >
                            Mark Unknown
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {!isCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D6E5DD]">
              <p className="text-xs text-[#627B72]">
                Agent Thozhan never invents personal values. Any field missing from your documents can be entered manually above.
              </p>
              <button
                type="button"
                onClick={handleConfirmAllPopulated}
                disabled={isPaused || busyAction === 'confirm-all'}
                className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap"
              >
                <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                {busyAction === 'confirm-all'
                  ? 'Saving Confirmations...'
                  : 'Confirm All Populated Fields'}
              </button>
            </div>
          )}
        </section>

        {/* STEP 4 & 5: PREPARATION, INTEGRATION MODE & HUMAN HANDOVER */}
        <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#064E3B]">
              Step 4 & 5 · Application Preparation & Citizen Handover
            </h2>
            <p className="text-xs text-[#415A51] mt-0.5">
              Choose an authorized integration path. When official portal APIs or browser automation are unavailable, Assisted Application Mode organizes your confirmed values safely.
            </p>
          </div>

          {/* Integration Mode Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <label
              className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                selectedMode === 'MODE_C_ASSISTED'
                  ? 'border-[#059669] bg-[#ECFDF5]'
                  : 'border-[#D6E5DD] bg-[#F7FAF8]'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="integration-mode"
                  checked={selectedMode === 'MODE_C_ASSISTED'}
                  onChange={() => setSelectedMode('MODE_C_ASSISTED')}
                  className="text-[#059669]"
                />
                <span className="text-xs font-bold text-[#064E3B]">
                  Mode C · Assisted Mode (Recommended)
                </span>
              </div>
              <p className="mt-2 text-xs text-[#415A51]">
                Available now. Generates a verified field checklist with one-click copy and portal entry tracking.
              </p>
            </label>

            <label
              className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                selectedMode === 'MODE_A_OFFICIAL_API'
                  ? 'border-[#059669] bg-[#ECFDF5]'
                  : 'border-[#D6E5DD] bg-[#F7FAF8]'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="integration-mode"
                  checked={selectedMode === 'MODE_A_OFFICIAL_API'}
                  onChange={() => setSelectedMode('MODE_A_OFFICIAL_API')}
                  className="text-[#059669]"
                />
                <span className="text-xs font-bold text-[#0D241C]">
                  Mode A · Official API
                </span>
              </div>
              <p className="mt-2 text-xs text-[#627B72]">
                {capabilities?.officialApi.available
                  ? 'Official partner API enabled.'
                  : 'Not configured. Selecting this safely falls back to Mode C without losing your confirmed values.'}
              </p>
            </label>

            <label
              className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                selectedMode === 'MODE_B_AUTHORIZED_AUTOMATION'
                  ? 'border-[#059669] bg-[#ECFDF5]'
                  : 'border-[#D6E5DD] bg-[#F7FAF8]'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="integration-mode"
                  checked={selectedMode === 'MODE_B_AUTHORIZED_AUTOMATION'}
                  onChange={() => setSelectedMode('MODE_B_AUTHORIZED_AUTOMATION')}
                  className="text-[#059669]"
                />
                <span className="text-xs font-bold text-[#0D241C]">
                  Mode B · Authorized Automation
                </span>
              </div>
              <p className="mt-2 text-xs text-[#627B72]">
                {capabilities?.authorizedAutomation.available
                  ? 'Authorized portal automation active (OTP/Payment excluded).'
                  : 'Disabled without portal owner authorization. Safely falls back to Mode C Assisted Mode.'}
              </p>
            </label>
          </div>

          {!isCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#415A51]">
                {!allRequiredConfirmed ? (
                  <span className="text-[#B45309] font-medium">
                    Confirm all {requiredFields.length} required fields in Step 3 before preparing.
                  </span>
                ) : (
                  <span className="text-[#047857] font-medium">
                    All required fields confirmed and ready for application preparation.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handlePrepareApplication}
                disabled={
                  !allRequiredConfirmed ||
                  !allRequiredPresent ||
                  isPaused ||
                  busyAction === 'prepare'
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#022C22] disabled:opacity-50 whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                {busyAction === 'prepare'
                  ? 'Preparing Application...'
                  : isPrepared
                  ? 'Refresh Prepared Checklist'
                  : 'Prepare Application Form'}
              </button>
            </div>
          )}

          {/* Assisted Mode Prepared Checklist & Human Handover */}
          {isPrepared && (
            <div className="pt-5 border-t border-[#D6E5DD] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#064E3B]">
                    Assisted Portal Entry Checklist
                  </h3>
                  <p className="text-xs text-[#415A51] tabular-nums">
                    {completedPortalCount} of {formFields.length} fields marked as entered on e-Sevai
                  </p>
                </div>

                {certificate?.portalUrl && (
                  <a
                    href={certificate.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#059669] bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#D1FAE5] whitespace-nowrap"
                  >
                    Open Official TN e-Sevai Portal
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="divide-y divide-[#D6E5DD] rounded-xl border border-[#D6E5DD] overflow-hidden">
                {formFields.map((def) => {
                  const row = fieldByKey.get(def.fieldKey);
                  const confirmedVal = row?.confirmedValue ?? '';
                  if (!confirmedVal && !def.required) return null;
                  const done = Boolean(row?.portalFieldCompleted);

                  return (
                    <div
                      key={def.fieldKey}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        done ? 'bg-[#ECFDF5]/60' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#627B72]">
                          {def.labelEn}
                          {row?.sourceDocumentTitle
                            ? ` · Source: ${row.sourceDocumentTitle}`
                            : ' · Manual confirmed entry'}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#0D241C] break-words">
                          {confirmedVal || '—'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(def.fieldKey, confirmedVal)}
                          disabled={!confirmedVal}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#ECFDF5]"
                        >
                          {copiedKey === def.fieldKey ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#064E3B] cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={done}
                            disabled={
                              isCompleted ||
                              busyAction === `portal-${def.fieldKey}`
                            }
                            onChange={(e) =>
                              handleTogglePortalField(
                                def.fieldKey,
                                e.target.checked
                              )
                            }
                            className="h-4 w-4 rounded border-[#059669] text-[#059669]"
                          />
                          Entered on Portal
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Human Handover Safety Box */}
              <div className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert
                    className="w-5 h-5 text-[#064E3B] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h4 className="text-sm font-bold text-[#064E3B]">
                      Citizen Control & Final Submission Handover
                    </h4>
                    <p className="mt-1 text-xs text-[#415A51] leading-relaxed">
                      For your security and compliance, Agent Thozhan never automates portal login, OTP verification, CAPTCHA solving, fee payment, legal declarations, or final submission. Complete those steps directly on the official Tamil Nadu e-Sevai Citizen Portal.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D6E5DD]">
                  <span className="text-xs text-[#627B72]">
                    {isCompleted && session.completedAt
                      ? `Confirmed submitted on ${formatShortDate(session.completedAt)}`
                      : 'Once you finish submitting on the official portal, confirm below.'}
                  </span>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={handleMarkCompletedByUser}
                      disabled={busyAction === 'complete'}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {busyAction === 'complete'
                        ? 'Saving...'
                        : 'I Submitted on Official e-Sevai Portal'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <ConfirmModal
          open={deleteTargetId !== null}
          title="Delete e-Sevai Application Session"
          description="Are you sure you want to remove this prepared application session? Your original Phase 1 documents in the Document Wallet will NOT be deleted."
          confirmLabel="Delete Session"
          danger
          busy={busyAction === 'delete'}
          onConfirm={handleDeleteSession}
          onCancel={() => setDeleteTargetId(null)}
        />
      </div>
    );
  }

  // ============================================
  // VIEW B: CERTIFICATE CATALOG & SAVED SESSIONS
  // ============================================
  return (
    <div className="space-y-8">
      {/* Intro & Honesty Banner */}
      <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#047857]">
              Phase 2 · Verified e-Sevai Application Assistance
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#064E3B]">
              Prepare e-Sevai Certificate Applications
            </h1>
            <p className="mt-2 text-sm text-[#415A51] max-w-2xl">
              Select a Tamil Nadu Revenue Department certificate, check required documents against your Phase 1 Document Wallet, verify extracted details field by field, and keep full control over OTP, payment, and final submission.
            </p>
          </div>

          <div className="rounded-xl border border-[#D6E5DD] bg-[#ECFDF5] p-4 lg:w-80 shrink-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#064E3B]">
              <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              Assisted Mode Active
            </div>
            <p className="mt-1.5 text-xs text-[#415A51] leading-relaxed">
              {capabilities?.assistedMode.reason ||
                'Confirmed values are organized into an assisted portal entry checklist with copy actions and progress tracking.'}
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Saved / In-Progress Application Sessions */}
      {applications.length > 0 && (
        <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#064E3B]">
                Your Saved Application Sessions
              </h2>
              <p className="text-xs text-[#627B72]">
                Resume an existing certificate draft or inspect progress
              </p>
            </div>
            <span className="text-xs font-mono text-[#064E3B] tabular-nums">
              {applications.length} saved
            </span>
          </div>

          <div className="mt-4 divide-y divide-[#D6E5DD]">
            {applications.map((app) => (
              <div
                key={app.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <p className="text-sm font-bold text-[#0D241C]">
                      {app.certificateNameEn}
                    </p>
                    {showTamil && app.certificateNameTa && (
                      <span className="text-xs text-[#047857]">
                        {app.certificateNameTa}
                      </span>
                    )}
                    <span aria-hidden="true" className="text-[#627B72]">
                      ·
                    </span>
                    <StatusToneText status={app.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#627B72] tabular-nums">
                    Session #{app.id} · Step {app.currentStep} of 5 · Updated{' '}
                    {formatShortDate(app.updatedAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectSessionId(app.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] whitespace-nowrap"
                  >
                    Open Session
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(app.id)}
                    className="rounded-lg border border-[#FECACA] p-2 text-[#DC2626] hover:bg-[#FEF2F2]"
                    title="Delete application session"
                    aria-label="Delete application session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Starter Certificates Catalog */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#064E3B]">
            Verified Starter Certificate Catalog
          </h2>
          <p className="text-xs text-[#627B72]">
            Requirements are clearly sourced and verified before matching your Phase 1 Document Wallet
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="rounded-2xl border border-[#D6E5DD] bg-white p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <p className="text-[11px] font-medium text-[#047857]">
                  {cert.department}
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-[#064E3B]">
                  {cert.nameEn}
                </h3>
                {showTamil && (
                  <p className="text-xs text-[#047857] mt-0.5">{cert.nameTa}</p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-[#415A51]">
                  {cert.description}
                </p>
                <p className="mt-3 text-[11px] text-[#627B72]">
                  Verified {cert.lastVerifiedDate} · Assisted Mode Ready
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#D6E5DD]">
                <button
                  type="button"
                  onClick={() => handleInspectCertificate(cert.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5] whitespace-nowrap"
                >
                  <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
                  View Requirements
                </button>
                <button
                  type="button"
                  onClick={() => handleStartApplication(cert.id)}
                  disabled={busyAction === `start-${cert.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap"
                >
                  {busyAction === `start-${cert.id}`
                    ? 'Starting...'
                    : 'Start Application'}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Optional Requirement Inspection Drawer/Panel */}
      {previewCertReq && (
        <section className="rounded-2xl border border-[#059669] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#047857]">
                Certificate Requirements Preview
              </p>
              <h3 className="mt-1 text-xl font-bold text-[#064E3B]">
                {previewCertReq.certificate.nameEn}
              </h3>
              <p className="mt-1 text-xs text-[#627B72]">
                Source: {previewCertReq.certificate.requirementSource} · Last Verified:{' '}
                {previewCertReq.certificate.lastVerifiedDate}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewCertReq(null)}
              className="rounded-lg border border-[#D6E5DD] px-3 py-1.5 text-xs font-medium text-[#415A51] hover:bg-[#F7FAF8]"
            >
              Close
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[#415A51]">
            {previewCertReq.certificate.eligibilityNotes}
          </p>

          {previewCertReq.requirements && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-4">
                <p className="font-bold text-[#064E3B]">
                  Required Document Categories
                </p>
                <ul className="mt-2 space-y-1 text-[#415A51] list-disc list-inside">
                  {previewCertReq.requirements.requiredCategorySlugsJson.map(
                    (slug) => (
                      <li key={slug}>{slug}</li>
                    )
                  )}
                </ul>
              </div>
              <div className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-4">
                <p className="font-bold text-[#064E3B]">
                  Application Fields to Review
                </p>
                <p className="mt-2 text-[#415A51] tabular-nums">
                  {previewCertReq.requirements.formFieldsSchemaJson.length}{' '}
                  structured fields will be checked against your matched documents and reviewed by you.
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                handleStartApplication(previewCertReq.certificate.id)
              }
              disabled={
                busyAction === `start-${previewCertReq.certificate.id}`
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#047857]"
            >
              Start Application & Check Wallet
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      <ConfirmModal
        open={deleteTargetId !== null}
        title="Delete e-Sevai Application Session"
        description="Are you sure you want to remove this saved application session? Your original Phase 1 documents in the Document Wallet will NOT be deleted."
        confirmLabel="Delete Session"
        danger
        busy={busyAction === 'delete'}
        onConfirm={handleDeleteSession}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
