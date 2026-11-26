import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileCheck,
  FilePlus2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  apiFetch,
  formatBytes,
  uploadDocumentWithProgress,
} from '../lib/api.ts';
import {
  createSyntheticIncomeCertificatePng,
  createSyntheticNativityCertificatePdf,
} from '../lib/syntheticDoc.ts';
import type {
  AppPage,
  DocumentCategory,
  VaultDocument,
} from '../types/vault.ts';

interface UploadPageProps {
  onNavigate: (page: AppPage) => void;
  onPreviewDocument: (docId: number) => void;
  initialCategorySlug?: string;
  onReturnToEsevai?: () => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export function UploadPage({
  onNavigate,
  onPreviewDocument,
  initialCategorySlug,
  onReturnToEsevai,
}: UploadPageProps) {
  const { getFreshToken, refreshProfile } = useAuth();
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState(initialCategorySlug || 'auto');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedResult, setUploadedResult] = useState<{
    document: VaultDocument;
    ocrProvider: string;
  } | null>(null);

  useEffect(() => {
    if (initialCategorySlug) {
      setCategorySlug(initialCategorySlug);
    }
  }, [initialCategorySlug]);

  useEffect(() => {
    apiFetch<{ categories: DocumentCategory[] }>('/api/categories', null)
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const validateAndSetFile = (candidate: File | null) => {
    setErrorMsg(null);
    setUploadedResult(null);
    if (!candidate) {
      setFile(null);
      return;
    }

    const ext = candidate.name.toLowerCase().split('.').pop() || '';
    if (!ALLOWED_MIME.has(candidate.type) && !['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) {
      setErrorMsg(
        'Unsupported file type. Please choose a PDF, JPG, JPEG, or PNG document.'
      );
      return;
    }

    if (candidate.size === 0) {
      setErrorMsg('The selected file is empty.');
      return;
    }

    if (candidate.size > MAX_BYTES) {
      setErrorMsg('File size exceeds the 10 MB maximum limit.');
      return;
    }

    setFile(candidate);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    validateAndSetFile(dropped);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || uploading) return;

    setErrorMsg(null);
    setUploading(true);
    setProgress(5);

    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const result = await uploadDocumentWithProgress<{
        document: VaultDocument;
        ocrProvider: string;
      }>({
        file,
        title: title.trim() || undefined,
        categorySlug,
        token,
        onProgress: setProgress,
      });

      setUploadedResult(result);
      setFile(null);
      setTitle('');
      setCategorySlug('auto');
      await refreshProfile();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Upload failed. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleGeneratePng = async () => {
    const sample = await createSyntheticIncomeCertificatePng();
    validateAndSetFile(sample);
    setTitle('Synthetic Income Certificate');
  };

  const handleGeneratePdf = () => {
    const sample = createSyntheticNativityCertificatePdf();
    validateAndSetFile(sample);
    setTitle('Synthetic Nativity Certificate');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {onReturnToEsevai && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#D6E5DD] bg-[#ECFDF5] px-4 py-3">
          <p className="text-xs font-medium text-[#064E3B]">
            Uploading supporting document for your e-Sevai certificate application.
          </p>
          <button
            type="button"
            onClick={onReturnToEsevai}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#022C22] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to e-Sevai Application
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[#064E3B]">
          Upload Single Document
        </h1>
        <p className="mt-1.5 text-sm text-[#415A51]">
          Add one PDF, JPG, JPEG, or PNG document (up to 10 MB) to your private citizen vault. Files are verified and stored with owner-only access.
        </p>

        {/* Safe Synthetic Test Document Helper */}
        <div className="mt-5 rounded-xl border border-[#D6E5DD] bg-[#ECFDF5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#064E3B]">
            <p className="font-semibold">
              Testing Phase 1? Generate a Safe Synthetic Document
            </p>
            <p className="mt-0.5 text-[#047857]">
              Do not upload real Aadhaar or bank documents during development testing.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGeneratePng}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#059669]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#D1FAE5]"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              Sample Income PNG
            </button>
            <button
              type="button"
              onClick={handleGeneratePdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#059669]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#D1FAE5]"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              Sample Nativity PDF
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              dragActive
                ? 'border-[#059669] bg-[#ECFDF5]'
                : 'border-[#CBE0D5] bg-[#F7FAF8]'
            }`}
          >
            <input
              id="vault-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => validateAndSetFile(e.target.files?.[0] || null)}
              className="sr-only"
            />
            <label
              htmlFor="vault-file-input"
              className="cursor-pointer flex flex-col items-center"
            >
              <UploadCloud className="w-9 h-9 text-[#059669]" aria-hidden="true" />
              {file ? (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-[#064E3B]">
                    {file.name}
                  </p>
                  <p className="text-xs text-[#415A51] tabular-nums mt-0.5">
                    {formatBytes(file.size)} · {file.type || 'Document'}
                  </p>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-[#0D241C]">
                    Drag & drop your file here, or click to browse
                  </p>
                  <p className="text-xs text-[#627B72] mt-1">
                    Supports PDF, JPG, JPEG, PNG up to 10 MB
                  </p>
                </div>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="doc-title-input"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Document Name (Optional)
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-named from file if blank"
                maxLength={100}
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="doc-category-select"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Document Category
              </label>
              <select
                id="doc-category-select"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
              >
                <option value="auto">Auto-detect with OCR & AI</option>
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.nameEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {uploading && (
            <div>
              <div className="flex items-center justify-between text-xs text-[#415A51] mb-1.5">
                <span>Validating, encrypting & running OCR...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E8F5EE] overflow-hidden">
                <div
                  className="h-full bg-[#059669] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="rounded-lg border border-[#D6E5DD] bg-white px-4 py-2.5 text-sm font-medium text-[#0D241C] hover:bg-[#F7FAF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!file || uploading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50 transition-colors"
            >
              <FileCheck className="w-4 h-4" aria-hidden="true" />
              {uploading ? 'Storing Document...' : 'Save to Private Vault'}
            </button>
          </div>
        </form>
      </div>

      {uploadedResult && (
        <div className="rounded-2xl border border-[#059669] bg-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#059669] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-[#064E3B]">
                  Document Stored Safely
                </h2>
                <p className="text-sm text-[#415A51] mt-0.5">
                  <strong>{uploadedResult.document.title}</strong> is saved under{' '}
                  <strong>{uploadedResult.document.categoryNameEn}</strong>.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onReturnToEsevai && (
                <button
                  type="button"
                  onClick={onReturnToEsevai}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Return & Re-check e-Sevai
                </button>
              )}
              <button
                type="button"
                onClick={() => onPreviewDocument(uploadedResult.document.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#022C22] whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Preview Now
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#D6E5DD] text-xs text-[#415A51]">
            <div>
              <span className="text-[#627B72] block">OCR Engine</span>
              <span className="font-medium text-[#0D241C]">
                {uploadedResult.ocrProvider === 'gemini'
                  ? 'Gemini Document OCR'
                  : 'Local Fallback Index'}
              </span>
            </div>
            <div>
              <span className="text-[#627B72] block">Processing Stage</span>
              <span className="font-medium text-[#0D241C]">
                {uploadedResult.document.processingStage || 'Stored'}
              </span>
            </div>
            <div>
              <span className="text-[#627B72] block">SHA-256 Integrity</span>
              <span className="font-mono text-[#0D241C] truncate block">
                {uploadedResult.document.checksumSha256.slice(0, 18)}...
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
