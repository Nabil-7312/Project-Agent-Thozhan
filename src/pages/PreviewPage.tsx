import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatBytes, formatShortDate } from '../lib/api.ts';
import type {
  AppPage,
  DocumentCategory,
  VaultDocument,
} from '../types/vault.ts';
import {
  ProcessingStageText,
  VerificationStatusText,
} from '../components/StatusLabel.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { DocumentViewer } from '../components/DocumentViewer.tsx';

interface PreviewPageProps {
  documentId: number | null;
  onNavigate: (page: AppPage) => void;
  onReturnToEsevai?: () => void;
}

export function PreviewPage({
  documentId,
  onNavigate,
  onReturnToEsevai,
}: PreviewPageProps) {
  const { getFreshToken, refreshProfile } = useAuth();
  const [doc, setDoc] = useState<VaultDocument | null>(null);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('other');
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchDocumentAndSignedUrl = useCallback(async () => {
    if (!documentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;

      const [docRes, urlRes, catRes] = await Promise.all([
        apiFetch<{ document: VaultDocument }>(
          `/api/documents/${documentId}`,
          token
        ),
        apiFetch<{ signedUrl: string; expiresAt: string }>(
          `/api/documents/${documentId}/signed-url`,
          token,
          { method: 'POST', body: JSON.stringify({ download: false }) }
        ),
        apiFetch<{ categories: DocumentCategory[] }>('/api/categories', null),
      ]);

      setDoc(docRes.document);
      setEditTitle(docRes.document.title);
      setEditCategory(docRes.document.categorySlug || 'other');
      setSignedUrl(urlRes.signedUrl);
      setExpiresAt(urlRes.expiresAt);
      setCategories(catRes.categories);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Document could not be loaded or access was denied.'
      );
    } finally {
      setLoading(false);
    }
  }, [documentId, getFreshToken]);

  useEffect(() => {
    fetchDocumentAndSignedUrl();
  }, [fetchDocumentAndSignedUrl]);

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    setSaving(true);
    setSaveNotice(null);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      const res = await apiFetch<{ document: VaultDocument }>(
        `/api/documents/${doc.id}`,
        token,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title: editTitle.trim(),
            categorySlug: editCategory,
          }),
        }
      );
      setDoc(res.document);
      setSaveNotice('Document details updated.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save changes.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVerified = async () => {
    if (!doc) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      const nextStatus =
        doc.verificationStatus === 'verified' ? 'pending' : 'verified';
      const res = await apiFetch<{ document: VaultDocument }>(
        `/api/documents/${doc.id}`,
        token,
        {
          method: 'PATCH',
          body: JSON.stringify({ verificationStatus: nextStatus }),
        }
      );
      setDoc(res.document);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update verification.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSecureDownload = async () => {
    if (!doc) return;
    try {
      const token = await getFreshToken();
      if (!token) return;
      const res = await apiFetch<{ signedUrl: string }>(
        `/api/documents/${doc.id}/signed-url`,
        token,
        { method: 'POST', body: JSON.stringify({ download: true }) }
      );
      const a = document.createElement('a');
      a.href = res.signedUrl;
      a.download = doc.originalFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to prepare download.'
      );
    }
  };

  const handleDelete = async () => {
    if (!doc) return;
    setDeleting(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await apiFetch(`/api/documents/${doc.id}`, token, {
        method: 'DELETE',
      });
      await refreshProfile();
      onNavigate('wallet');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete document.'
      );
      setDeleting(false);
    }
  };

  if (!documentId) {
    return (
      <div className="rounded-2xl border border-[#D6E5DD] bg-white p-8 text-center">
        <p className="text-sm text-[#415A51]">No document selected for preview.</p>
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="mt-4 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white"
        >
          Go to Document Wallet
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 rounded-xl border border-[#D6E5DD] bg-white animate-pulse" />
        <div className="h-[460px] rounded-2xl border border-[#D6E5DD] bg-white animate-pulse" />
      </div>
    );
  }

  if (errorMsg && !doc) {
    return (
      <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6">
        <p className="text-sm font-medium text-[#991B1B]">{errorMsg}</p>
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="mt-4 rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Document Wallet
        </button>
      </div>
    );
  }

  if (!doc) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#064E3B] hover:underline underline-offset-4"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Document Wallet
          </button>
          {onReturnToEsevai && (
            <button
              type="button"
              onClick={onReturnToEsevai}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#059669]/30 bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#064E3B] hover:bg-[#D1FAE5]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to e-Sevai Application
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleVerified}
            disabled={saving}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              doc.verificationStatus === 'verified'
                ? 'border border-[#D6E5DD] bg-white text-[#064E3B] hover:bg-[#F7FAF8]'
                : 'bg-[#059669] text-white hover:bg-[#047857]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            {doc.verificationStatus === 'verified'
              ? 'Mark Pending'
              : 'Confirm Verified'}
          </button>

          <button
            type="button"
            onClick={handleSecureDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-white px-4 py-2 text-xs font-semibold text-[#0D241C] hover:bg-[#ECFDF5]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download
          </button>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Secure File Viewer */}
        <div className="lg:col-span-8 rounded-2xl border border-[#D6E5DD] bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D6E5DD] bg-[#F7FAF8] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-[#415A51]">
              <Shield className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              <span>
                Authenticated Signed Preview ·{' '}
                {expiresAt
                  ? `Expires ${new Date(expiresAt).toLocaleTimeString()}`
                  : 'Short-lived access'}
              </span>
            </div>
            <button
              type="button"
              onClick={fetchDocumentAndSignedUrl}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#064E3B] hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh Link
            </button>
          </div>

          <div className="bg-[#EEF5F1] min-h-[480px]">
            {signedUrl ? (
              <DocumentViewer
                signedUrl={signedUrl}
                mimeType={doc.mimeType}
                title={doc.title}
                onDownload={handleSecureDownload}
              />
            ) : (
              <div className="min-h-[480px] flex items-center justify-center p-6">
                <p className="text-sm text-[#415A51]">
                  Unable to render signed preview.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Metadata, OCR Text & Edit Controls */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <VerificationStatusText status={doc.verificationStatus} />
              <ProcessingStageText stage={doc.processingStage} />
            </div>

            <form onSubmit={handleSaveMetadata} className="space-y-3.5">
              <div>
                <label
                  htmlFor="edit-doc-title"
                  className="block text-xs font-semibold text-[#415A51]"
                >
                  Document Name
                </label>
                <input
                  id="edit-doc-title"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D6E5DD] px-3 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-doc-category"
                  className="block text-xs font-semibold text-[#415A51]"
                >
                  Category
                </label>
                <select
                  id="edit-doc-category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D6E5DD] px-3 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              {saveNotice && (
                <p className="text-xs font-medium text-[#047857]">
                  {saveNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#022C22] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Update Details'}
              </button>
            </form>

            <dl className="pt-4 border-t border-[#D6E5DD] space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#627B72]">Original File</dt>
                <dd className="text-[#0D241C] font-medium truncate max-w-[180px]">
                  {doc.originalFilename}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#627B72]">Size</dt>
                <dd className="text-[#0D241C] tabular-nums">
                  {formatBytes(doc.fileSizeBytes)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#627B72]">Uploaded</dt>
                <dd className="text-[#0D241C] tabular-nums">
                  {formatShortDate(doc.createdAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#627B72]">OCR Engine</dt>
                <dd className="text-[#0D241C]">
                  {doc.ocrProvider === 'gemini' ? 'Gemini OCR' : 'Local Fallback'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6">
            <h2 className="text-sm font-semibold text-[#064E3B]">
              Extracted OCR & Classification Notes
            </h2>
            {doc.aiNotes && (
              <p className="mt-2 text-xs text-[#047857]">{doc.aiNotes}</p>
            )}
            <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-[#F7FAF8] border border-[#D6E5DD] p-3 text-xs leading-relaxed text-[#415A51] max-h-48 overflow-y-auto font-sans">
              {doc.extractedText ||
                doc.docSummary ||
                'No extracted text recorded.'}
            </pre>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={deleteOpen}
        title="Delete Document Permanently"
        description={`Are you sure you want to delete "${doc.title}"? This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
