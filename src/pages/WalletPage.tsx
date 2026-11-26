import { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  FolderLock,
  Search,
  Trash2,
  UploadCloud,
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

interface WalletPageProps {
  initialCategoryFilter: string;
  onNavigate: (page: AppPage) => void;
  onPreviewDocument: (docId: number) => void;
}

export function WalletPage({
  initialCategoryFilter,
  onNavigate,
  onPreviewDocument,
}: WalletPageProps) {
  const { getFreshToken, refreshProfile } = useAuth();
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(
    initialCategoryFilter || 'all'
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VaultDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setCategoryFilter(initialCategoryFilter || 'all');
  }, [initialCategoryFilter]);

  useEffect(() => {
    apiFetch<{ categories: DocumentCategory[] }>('/api/categories', null)
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;

      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const queryStr = params.toString();
      const res = await apiFetch<{ documents: VaultDocument[] }>(
        `/api/documents${queryStr ? `?${queryStr}` : ''}`,
        token
      );
      setDocuments(res.documents);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load your documents.'
      );
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, getFreshToken, search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDocuments();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDocuments]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await apiFetch(`/api/documents/${deleteTarget.id}`, token, {
        method: 'DELETE',
      });
      setDocuments((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      setDeleteTarget(null);
      await refreshProfile();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not delete document.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#064E3B]">
              Personal Document Wallet
            </h1>
            <p className="text-sm text-[#415A51] mt-1">
              Search, filter, preview, verify, or delete your private citizen records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-4 h-4" aria-hidden="true" />
            Add Document
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#D6E5DD]">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-[#627B72] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by document name or filename..."
              className="w-full rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] pl-10 pr-3.5 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] px-3.5 py-2 text-sm text-[#0D241C] focus:border-[#059669] focus:bg-white focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1 rounded-lg bg-[#F7FAF8] border border-[#D6E5DD] p-1">
            {[
              { value: 'all', label: 'All' },
              { value: 'verified', label: 'Verified' },
              { value: 'pending', label: 'Pending' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.value
                    ? 'bg-white text-[#064E3B] shadow-xs'
                    : 'text-[#627B72] hover:text-[#0D241C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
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

      {/* Document Table / List */}
      <div className="rounded-2xl border border-[#D6E5DD] bg-white overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 rounded-lg bg-[#F7FAF8] animate-pulse"
              />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center">
            <FolderLock className="w-10 h-10 text-[#059669] mx-auto" />
            <h2 className="mt-3 text-base font-semibold text-[#064E3B]">
              No matching documents found
            </h2>
            <p className="mt-1 text-sm text-[#415A51]">
              {search || categoryFilter !== 'all' || statusFilter !== 'all'
                ? 'Try clearing your search or category filters.'
                : 'Upload your first synthetic test document to populate your private wallet.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {(search || categoryFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setStatusFilter('all');
                  }}
                  className="rounded-lg border border-[#D6E5DD] bg-white px-4 py-2 text-xs font-medium text-[#0D241C] hover:bg-[#F7FAF8]"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                Upload Document
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D6E5DD] bg-[#F7FAF8] text-xs font-semibold text-[#415A51]">
                  <th className="py-3.5 px-5">Document Name</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Upload Date</th>
                  <th className="py-3.5 px-4">Processing</th>
                  <th className="py-3.5 px-4">Verification</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6E5DD] text-sm">
                {documents.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-[#F7FAF8]/75 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => onPreviewDocument(doc.id)}
                        className="text-left font-semibold text-[#0D241C] hover:text-[#059669] transition-colors"
                      >
                        {doc.title}
                      </button>
                      <p className="text-xs text-[#627B72] tabular-nums mt-0.5">
                        {doc.originalFilename} · {formatBytes(doc.fileSizeBytes)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#415A51]">
                      {doc.categoryNameEn || 'Other Civic Documents'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#627B72] tabular-nums whitespace-nowrap">
                      {formatShortDate(doc.createdAt)}
                    </td>
                    <td className="py-3.5 px-4">
                      <ProcessingStageText stage={doc.processingStage} />
                    </td>
                    <td className="py-3.5 px-4">
                      <VerificationStatusText status={doc.verificationStatus} />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPreviewDocument(doc.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D6E5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#ECFDF5] whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] whitespace-nowrap"
                          aria-label={`Delete ${doc.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Document Permanently"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"? This removes both the encrypted vault file and its metadata record.`
            : ''
        }
        confirmLabel="Delete Permanently"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
