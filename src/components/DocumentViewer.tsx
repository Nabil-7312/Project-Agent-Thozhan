import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileWarning,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface DocumentViewerProps {
  signedUrl: string;
  mimeType: string;
  title: string;
  onDownload: () => void;
}

export function DocumentViewer({
  signedUrl,
  mimeType,
  title,
  onDownload,
}: DocumentViewerProps) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageObjectUrl, setImageObjectUrl] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.2);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;
    let loadedPdf: pdfjsLib.PDFDocumentProxy | null = null;

    async function loadContent() {
      setLoading(true);
      setErrorMsg(null);
      setImageObjectUrl(null);
      setPdfDoc(null);
      setPageNumber(1);
      setTotalPages(0);

      try {
        const res = await fetch(signedUrl);
        if (!res.ok) {
          let message = `Unable to load document preview (HTTP ${res.status}).`;
          try {
            const json = (await res.json()) as { error?: string };
            if (json?.error) message = json.error;
          } catch {
            // Non-JSON error body
          }
          throw new Error(message);
        }

        const blob = await res.blob();
        if (!active) return;

        if (mimeType === 'application/pdf') {
          const buffer = await blob.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({
            data: new Uint8Array(buffer),
          });
          loadedPdf = await loadingTask.promise;
          if (!active) {
            await loadingTask.destroy();
            return;
          }
          setPdfDoc(loadedPdf);
          setTotalPages(loadedPdf.numPages);
          setPageNumber(1);
        } else {
          createdObjectUrl = URL.createObjectURL(blob);
          setImageObjectUrl(createdObjectUrl);
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to render this document inline.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadContent();

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
      if (loadedPdf) {
        loadedPdf.cleanup().catch(() => {});
      }
    };
  }, [mimeType, signedUrl]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderPdfPage() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) {
          const name = (err as { name?: string })?.name;
          if (name !== 'RenderingCancelledException') {
            console.error('PDF page render error:', err);
            setErrorMsg('Unable to render this PDF page. You can still download the original file.');
          }
        }
      }
    }

    renderPdfPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  if (loading) {
    return (
      <div className="min-h-[480px] flex flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#059669] border-t-transparent animate-spin" />
        <p className="text-sm font-medium text-[#064E3B]">
          Loading encrypted document preview...
        </p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="min-h-[420px] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <FileWarning className="w-10 h-10 text-[#B45309]" aria-hidden="true" />
        <div className="max-w-md space-y-1.5">
          <p className="text-sm font-semibold text-[#0D241C]">
            Inline Preview Unavailable
          </p>
          <p className="text-xs text-[#415A51]">{errorMsg}</p>
        </div>
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#022C22]"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download Original File
        </button>
      </div>
    );
  }

  if (mimeType === 'application/pdf' && pdfDoc) {
    return (
      <div className="w-full flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-[#D6E5DD]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5] disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-[#0D241C] tabular-nums px-1">
              Page {pageNumber} of {totalPages}
            </span>
            <button
              type="button"
              disabled={pageNumber >= totalPages}
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5] disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(1))))}
              className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-[#415A51] tabular-nums w-12 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(1))))}
              className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-auto max-h-[600px] flex justify-center bg-[#EEF5F1]">
          <canvas
            ref={canvasRef}
            className="rounded-md shadow-sm border border-[#D6E5DD] bg-white max-w-full h-auto"
          />
        </div>
      </div>
    );
  }

  if (imageObjectUrl) {
    return (
      <div className="w-full flex flex-col">
        <div className="flex items-center justify-end gap-1.5 px-4 py-2.5 bg-white border-b border-[#D6E5DD]">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(1))))}
            className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5]"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-[#415A51] tabular-nums w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(1))))}
            className="rounded-md border border-[#D6E5DD] p-1.5 text-[#064E3B] hover:bg-[#ECFDF5]"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-auto max-h-[600px] flex items-center justify-center bg-[#EEF5F1]">
          <img
            src={imageObjectUrl}
            alt={title}
            style={{ transform: `scale(${scale / 1.2})`, transformOrigin: 'center top' }}
            className="max-h-[540px] max-w-full rounded-lg border border-[#D6E5DD] bg-white object-contain transition-transform"
          />
        </div>
      </div>
    );
  }

  return null;
}
