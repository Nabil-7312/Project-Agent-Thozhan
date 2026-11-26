import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatBytes, formatShortDate } from '../lib/api.ts';
import type { AppPage, DashboardData } from '../types/vault.ts';
import { VerificationStatusText } from '../components/StatusLabel.tsx';

interface DashboardPageProps {
  onNavigate: (page: AppPage) => void;
  onPreviewDocument: (docId: number) => void;
  onFilterCategory: (categorySlug: string) => void;
}

export function DashboardPage({
  onNavigate,
  onPreviewDocument,
  onFilterCategory,
}: DashboardPageProps) {
  const { profile, getFreshToken } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      const res = await apiFetch<DashboardData>('/api/dashboard', token);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load dashboard metrics.'
      );
    } finally {
      setLoading(false);
    }
  }, [getFreshToken]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-[#D6E5DD] bg-white animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-6">
        <p className="text-sm font-medium text-[#991B1B]">
          {error || 'Unable to load dashboard.'}
        </p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#022C22]"
        >
          Retry
        </button>
      </div>
    );
  }

  const { summary, categoryBreakdown, recentDocuments, checklist } = data;
  const uploadedSlugs = new Set(
    categoryBreakdown.filter((c) => (c.count ?? 0) > 0).map((c) => c.slug)
  );
  const nextRecommendedStep =
    checklist.find((step) => !uploadedSlugs.has(step.categorySlug)) ?? null;
  const completedSteps = checklist.filter((step) =>
    uploadedSlugs.has(step.categorySlug)
  ).length;
  const storagePct = Math.min(
    100,
    Math.round(
      (summary.storageUsedBytes / Math.max(1, summary.storageQuotaBytes)) * 100
    )
  );
  const showTamil =
    profile?.preferredLanguage === 'ta' ||
    profile?.preferredLanguage === 'bilingual';

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#047857]">
            {showTamil
              ? `வணக்கம், ${profile?.fullName} · ${profile?.district} மாவட்டம்`
              : `Welcome back · ${profile?.district} Citizen Vault`}
          </p>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#064E3B]">
            Hello, {profile?.fullName || 'Citizen'}
          </h1>
          <p className="mt-2 text-sm text-[#415A51] max-w-2xl">
            Keep your certificates organized in one private wallet. Upload one document at a time with guided checks, or preview and verify files anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('esevai')}
            className="rounded-lg border border-[#059669]/40 bg-white px-4 py-2.5 text-sm font-semibold text-[#064E3B] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
          >
            Prepare e-Sevai Certificate
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agent')}
            className="rounded-lg border border-[#D6E5DD] bg-[#ECFDF5] px-4 py-2.5 text-sm font-medium text-[#064E3B] hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
          >
            Guided Upload Assistant
          </button>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] transition-colors whitespace-nowrap"
          >
            <UploadCloud className="w-4 h-4" aria-hidden="true" />
            Upload Document
          </button>
        </div>
      </section>

      {/* KPI Metrics Row */}
      <section aria-label="Vault statistics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#627B72]">
              <span>Total Documents</span>
              <FileText className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-bold text-[#064E3B] tabular-nums">
              {summary.totalDocuments}
            </p>
            <p className="mt-1 text-xs text-[#415A51]">
              Stored in private vault
            </p>
          </div>

          <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#627B72]">
              <span>Verified Documents</span>
              <CheckCircle2 className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-bold text-[#047857] tabular-nums">
              {summary.verifiedDocuments}
            </p>
            <p className="mt-1 text-xs text-[#415A51]">
              Confirmed by you
            </p>
          </div>

          <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#627B72]">
              <span>Pending Review</span>
              <Clock3 className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-bold text-[#0D241C] tabular-nums">
              {summary.pendingDocuments}
            </p>
            <p className="mt-1 text-xs text-[#415A51]">
              Awaiting your confirmation
            </p>
          </div>

          <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#627B72]">
              <span>Storage Usage</span>
              <HardDrive className="w-4 h-4 text-[#064E3B]" aria-hidden="true" />
            </div>
            <p className="mt-3 text-2xl font-bold text-[#064E3B] tabular-nums">
              {formatBytes(summary.storageUsedBytes)}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#E8F5EE] overflow-hidden">
              <div
                className="h-full bg-[#059669]"
                style={{ width: `${storagePct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-[#627B72] tabular-nums">
              {storagePct}% of {formatBytes(summary.storageQuotaBytes)}
            </p>
          </div>
        </div>
      </section>

      {/* Main Split: Intelligent Personal Document Assistant + Recent Uploads */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* AI Agent Interaction Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-[#D6E5DD] bg-[#064E3B] text-white p-6">
          <div className="flex items-center gap-3.5">
            {!emblemFailed ? (
              <img
                src="/src/assets/images/thozhan_assistant_emblem_1795707866908.jpg"
                alt="Agent Thozhan emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#059669] flex items-center justify-center shrink-0">
                <FolderOpen className="w-6 h-6 text-white" />
              </div>
            )}
            <div>
              <h2 className="text-lg font-semibold text-white">
                Thozhan Document Assistant
              </h2>
              <p className="text-xs text-[#A7F3D0] tabular-nums">
                Checklist Progress: {completedSteps} of {checklist.length} core records
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-[#022C22]/75 p-4 border border-white/10">
            {nextRecommendedStep ? (
              <>
                <p className="text-xs font-medium text-[#34D399]">
                  Recommended Next Document (Step {nextRecommendedStep.stepNumber})
                </p>
                <p className="mt-1.5 text-base font-semibold text-white">
                  {nextRecommendedStep.documentTitleEn}
                </p>
                {showTamil && (
                  <p className="mt-0.5 text-xs text-[#A7F3D0]">
                    {nextRecommendedStep.documentTitleTa}
                  </p>
                )}
                <p className="mt-2.5 text-xs leading-relaxed text-[#D1FAE5]/90">
                  {nextRecommendedStep.whyRequiredEn}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-[#34D399]">
                  Core Citizen Vault Complete
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#D1FAE5]">
                  All 5 essential citizen document categories are present in your vault. You can upload additional certificates or verify pending items anytime.
                </p>
              </>
            )}
          </div>

          <div className="mt-5 space-y-2">
            {checklist.map((step) => {
              const done = uploadedSlugs.has(step.categorySlug);
              return (
                <div
                  key={step.stepNumber}
                  className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-white/10 last:border-b-0"
                >
                  <span
                    className={
                      done ? 'text-[#A7F3D0]' : 'text-white/80'
                    }
                  >
                    0{step.stepNumber}. {step.documentTitleEn.split(' (')[0]}
                  </span>
                  <span className="font-medium shrink-0">
                    {done ? 'Stored' : 'Needed'}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('agent')}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] transition-colors"
          >
            {nextRecommendedStep
              ? 'Open Guided Upload Workspace'
              : 'Ask Thozhan Assistant'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Recent Uploads */}
        <div className="lg:col-span-7 rounded-2xl border border-[#D6E5DD] bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#064E3B]">
                Recent Uploads
              </h2>
              <p className="text-xs text-[#627B72]">
                Latest documents added to your private wallet
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="text-sm font-medium text-[#059669] hover:text-[#047857] hover:underline underline-offset-4 whitespace-nowrap"
            >
              View All Documents
            </button>
          </div>

          {recentDocuments.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#D6E5DD] bg-[#F7FAF8] p-8 text-center">
              <FolderOpen className="w-8 h-8 text-[#059669] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#0D241C]">
                Your Document Wallet is empty
              </p>
              <p className="mt-1 text-xs text-[#415A51]">
                Upload your first synthetic test document or start with the guided assistant.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="mt-4 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                Upload First Document
              </button>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-[#D6E5DD]">
              {recentDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0D241C] truncate">
                      {doc.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#627B72]">
                      <span>{doc.categoryNameEn || 'Civic Document'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatShortDate(doc.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatBytes(doc.fileSizeBytes)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <VerificationStatusText status={doc.verificationStatus} />
                    <button
                      type="button"
                      onClick={() => onPreviewDocument(doc.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      Preview
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Document Categories Grid */}
      <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#064E3B]">
              Document Categories
            </h2>
            <p className="text-xs text-[#627B72]">
              Select any category to filter your Personal Document Wallet
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {categoryBreakdown.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onFilterCategory(cat.slug)}
              className="text-left rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-4 hover:border-[#059669] hover:bg-[#ECFDF5] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0D241C] truncate">
                  {cat.nameEn}
                </p>
                <span className="font-mono text-xs font-semibold text-[#064E3B] tabular-nums">
                  {cat.count ?? 0}
                </span>
              </div>
              {showTamil && (
                <p className="mt-0.5 text-xs text-[#047857] truncate">
                  {cat.nameTa}
                </p>
              )}
              <p className="mt-1.5 text-xs text-[#627B72] truncate">
                {cat.acceptedExamples}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
