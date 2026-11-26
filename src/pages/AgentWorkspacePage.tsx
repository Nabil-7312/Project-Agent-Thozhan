import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  FilePlus2,
  Send,
  Sparkles,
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
  AgentGuidanceResponse,
  AppPage,
  DashboardData,
  ESevaiServiceGuide,
  VaultDocument,
} from '../types/vault.ts';

interface AgentWorkspacePageProps {
  onNavigate: (page: AppPage) => void;
  onPreviewDocument: (docId: number) => void;
}

interface ConversationMessage {
  id: string;
  sender: 'agent' | 'user';
  textEn: string;
  textTa?: string;
  uploadedDoc?: VaultDocument;
  serviceGuide?: ESevaiServiceGuide | null;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export function AgentWorkspacePage({
  onNavigate,
  onPreviewDocument,
}: AgentWorkspacePageProps) {
  const { profile, getFreshToken, refreshProfile } = useAuth();
  const [guidance, setGuidance] = useState<AgentGuidanceResponse | null>(null);
  const [services, setServices] = useState<ESevaiServiceGuide[]>([]);
  const [checklist, setChecklist] = useState<DashboardData['checklist']>([]);
  const [uploadedSlugs, setUploadedSlugs] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [userInput, setUserInput] = useState('');
  const [asking, setAsking] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const showTamil =
    profile?.preferredLanguage === 'ta' ||
    profile?.preferredLanguage === 'bilingual';

  const loadWorkspaceState = useCallback(
    async (lastUploadedTitle?: string) => {
      try {
        const token = await getFreshToken();
        if (!token) return;

        const [dash, guide] = await Promise.all([
          apiFetch<DashboardData>('/api/dashboard', token),
          apiFetch<AgentGuidanceResponse>('/api/agent/guide', token, {
            method: 'POST',
            body: JSON.stringify({
              message: lastUploadedTitle
                ? `I just uploaded ${lastUploadedTitle}. What should I upload next?`
                : 'Start guided document collection.',
              lastUploadedTitle,
            }),
          }),
        ]);

        setChecklist(dash.checklist);
        setUploadedSlugs(
          new Set(
            dash.categoryBreakdown
              .filter((c) => (c.count ?? 0) > 0)
              .map((c) => c.slug)
          )
        );
        setGuidance(guide);
        if (guide.services && guide.services.length > 0) {
          setServices(guide.services);
        }

        setMessages((prev) => {
          if (prev.length === 0) {
            return [
              {
                id: `agent-init-${Date.now()}`,
                sender: 'agent',
                textEn: guide.replyEn,
                textTa: guide.replyTa,
              },
            ];
          }
          return prev;
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to initialize Thozhan Assistant.'
        );
      }
    },
    [getFreshToken]
  );

  useEffect(() => {
    loadWorkspaceState();
  }, [loadWorkspaceState]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const validateFile = (file: File): string | null => {
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const validExt = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
    if (!ALLOWED_TYPES.has(file.type) && !validExt) {
      return 'Only PDF, JPG, JPEG, and PNG files are accepted.';
    }
    if (file.size > MAX_BYTES) {
      return 'File exceeds the 10 MB size limit.';
    }
    if (file.size === 0) {
      return 'Selected file is empty.';
    }
    return null;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationErr = validateFile(file);
    if (validationErr) {
      setErrorMsg(validationErr);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleGuidedUpload = async () => {
    if (!selectedFile) return;
    setErrorMsg(null);
    setUploading(true);
    setProgress(5);

    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const targetCategorySlug = guidance?.nextStep?.categorySlug || 'auto';

      const uploadRes = await uploadDocumentWithProgress<{
        document: VaultDocument;
      }>({
        file: selectedFile,
        categorySlug: targetCategorySlug,
        token,
        onProgress: setProgress,
      });

      const doc = uploadRes.document;

      setMessages((prev) => [
        ...prev,
        {
          id: `user-upload-${Date.now()}`,
          sender: 'user',
          textEn: `Uploaded "${doc.originalFilename}" (${formatBytes(doc.fileSizeBytes)})`,
        },
      ]);

      const nextGuide = await apiFetch<AgentGuidanceResponse>(
        '/api/agent/guide',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            message: `I uploaded ${doc.title}. Confirm and guide me to the next document.`,
            lastUploadedTitle: doc.title,
          }),
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `agent-confirm-${Date.now()}`,
          sender: 'agent',
          textEn: nextGuide.replyEn,
          textTa: nextGuide.replyTa,
          uploadedDoc: doc,
        },
      ]);

      setGuidance(nextGuide);
      setSelectedFile(null);
      await refreshProfile();
      await loadWorkspaceState(doc.title);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Upload failed. Please try again.'
      );
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const sendChatQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;

    setErrorMsg(null);
    setAsking(true);

    setMessages((prev) => [
      ...prev,
      {
        id: `user-msg-${Date.now()}`,
        sender: 'user',
        textEn: trimmed,
      },
    ]);

    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');

      const guide = await apiFetch<AgentGuidanceResponse>(
        '/api/agent/guide',
        token,
        {
          method: 'POST',
          body: JSON.stringify({ message: trimmed }),
        }
      );

      setGuidance(guide);
      if (guide.services && guide.services.length > 0) {
        setServices(guide.services);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `agent-msg-${Date.now()}`,
          sender: 'agent',
          textEn: guide.replyEn,
          textTa: guide.replyTa,
          serviceGuide: guide.matchedService ?? null,
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not reach assistant right now.'
      );
    } finally {
      setAsking(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = userInput.trim();
    if (!trimmed || asking) return;
    setUserInput('');
    await sendChatQuestion(trimmed);
  };

  const handleLoadSyntheticSample = async () => {
    setErrorMsg(null);
    const nextSlug = guidance?.nextStep?.categorySlug;
    try {
      const sample =
        nextSlug === 'residence-nativity'
          ? createSyntheticNativityCertificatePdf()
          : await createSyntheticIncomeCertificatePng();
      setSelectedFile(sample);
    } catch {
      setErrorMsg('Could not create synthetic sample in browser.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Guided Step Tracker */}
      <aside className="lg:col-span-4 rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-5">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/thozhan_assistant_emblem_1795707866908.jpg"
            alt="Thozhan Assistant"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-lg object-cover border border-[#D6E5DD]"
          />
          <div>
            <h1 className="text-base font-bold text-[#064E3B]">
              Guided Vault Checklist
            </h1>
            <p className="text-xs text-[#627B72] tabular-nums">
              {guidance?.completedCount ?? 0} of {guidance?.totalSteps ?? 5} collected
            </p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#415A51]">
          We collect one document at a time so nothing feels overwhelming. Every file is verified and stored privately.
        </p>

        <div className="space-y-2.5">
          {checklist.map((step) => {
            const done = uploadedSlugs.has(step.categorySlug);
            const active = guidance?.nextStep?.stepNumber === step.stepNumber;
            return (
              <div
                key={step.stepNumber}
                className={`rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-[#059669] bg-[#ECFDF5]'
                    : done
                    ? 'border-[#D6E5DD] bg-[#F7FAF8]'
                    : 'border-[#D6E5DD] bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#064E3B]">
                      0{step.stepNumber}. {step.documentTitleEn.split(' (')[0]}
                    </p>
                    {showTamil && (
                      <p className="text-[11px] text-[#047857] mt-0.5">
                        {step.documentTitleTa}
                      </p>
                    )}
                  </div>
                  {done ? (
                    <CheckCircle2
                      className="w-4 h-4 text-[#059669] shrink-0"
                      aria-label="Collected"
                    />
                  ) : (
                    <span className="text-[11px] font-medium text-[#627B72] shrink-0">
                      {active ? 'Current' : 'Next'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('esevai')}
            className="w-full rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] transition-colors"
          >
            Open e-Sevai Assist
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="w-full rounded-lg border border-[#D6E5DD] bg-white px-4 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#ECFDF5] transition-colors"
          >
            Open Document Wallet
          </button>
        </div>
      </aside>

      {/* Right Column: Conversational Assistant + Single Document Dropzone */}
      <section className="lg:col-span-8 space-y-5">
        {/* Conversation Feed */}
        <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D6E5DD] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#064E3B]">
                Agent Thozhan Personal Document Assistant
              </h2>
              <p className="text-xs text-[#627B72]">
                Simple English & Tamil-friendly guidance · TN e-Sevai eligibility, guidelines & required documents
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              TN e-Sevai Guide
            </span>
          </div>

          {/* TN e-Sevai Quick Service Guide Buttons */}
          {services.length > 0 && (
            <div className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B]">
                  <BookOpen className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                  TN e-Sevai Service Guidelines & Documents
                </span>
                <a
                  href="https://www.tnesevai.tn.gov.in/Citizen/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] hover:underline whitespace-nowrap"
                >
                  tnesevai.tn.gov.in
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
              <div className="flex flex-wrap gap-2">
                {services.map((svc) => (
                  <button
                    key={svc.serviceCode}
                    type="button"
                    disabled={asking}
                    onClick={() =>
                      sendChatQuestion(
                        `Show guidelines, eligibility, and documents required for ${svc.serviceCode} ${svc.nameEn}`
                      )
                    }
                    className="rounded-lg border border-[#D6E5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#064E3B] hover:border-[#059669] hover:bg-[#ECFDF5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {svc.serviceCode} · {svc.nameEn.replace(' Certificate', '')}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={asking}
                  onClick={() =>
                    sendChatQuestion(
                      'What are the general TN e-Sevai portal guidelines and fees?'
                    )
                  }
                  className="rounded-lg border border-[#D6E5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#415A51] hover:border-[#059669] hover:bg-[#ECFDF5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  General Portal Rules
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl p-4 text-sm ${
                  msg.sender === 'agent'
                    ? 'bg-[#F7FAF8] border border-[#D6E5DD] text-[#0D241C]'
                    : 'bg-[#064E3B] text-white ml-8'
                }`}
              >
                <p className="text-xs font-semibold opacity-75 mb-1">
                  {msg.sender === 'agent' ? 'Agent Thozhan' : profile?.fullName || 'You'}
                </p>
                <p className="leading-relaxed">{msg.textEn}</p>
                {showTamil && msg.textTa && (
                  <p className="mt-2 text-xs leading-relaxed text-[#047857]">
                    {msg.textTa}
                  </p>
                )}

                {/* Structured TN e-Sevai Service Guide Card inside Chat */}
                {msg.serviceGuide && (
                  <div className="mt-4 rounded-xl border border-[#D6E5DD] bg-white p-4 space-y-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D6E5DD] pb-3">
                      <div>
                        <p className="font-bold text-sm text-[#064E3B]">
                          {msg.serviceGuide.serviceCode} · {msg.serviceGuide.nameEn}
                          {showTamil ? ` (${msg.serviceGuide.nameTa})` : ''}
                        </p>
                        <p className="mt-0.5 text-[#627B72]">
                          {msg.serviceGuide.department} · {msg.serviceGuide.officialFee} ·{' '}
                          {msg.serviceGuide.canRequired ? 'CAN Required' : 'CAN Optional'}
                        </p>
                      </div>
                      <a
                        href={msg.serviceGuide.officialPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669] hover:underline whitespace-nowrap shrink-0"
                      >
                        Official TN e-Sevai
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>

                    <div>
                      <p className="font-bold text-[#064E3B]">Eligibility</p>
                      <ul className="mt-1.5 space-y-1 list-disc list-inside text-[#415A51]">
                        {msg.serviceGuide.eligibility.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="font-bold text-[#064E3B]">
                        TN e-Sevai Guidelines ({msg.serviceGuide.workflowSummary})
                      </p>
                      <ul className="mt-1.5 space-y-1 list-disc list-inside text-[#415A51]">
                        {msg.serviceGuide.guidelines.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="font-bold text-[#064E3B]">
                        Documents Required (Checked Against Your Vault)
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {msg.serviceGuide.requiredDocuments.map((docItem, idx) => {
                          const inVault =
                            docItem.categorySlug !== null &&
                            uploadedSlugs.has(docItem.categorySlug);
                          return (
                            <div
                              key={idx}
                              className="flex items-start justify-between gap-3 rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] px-3 py-2"
                            >
                              <div>
                                <p className="font-medium text-[#0D241C]">
                                  {docItem.labelEn}
                                  {!docItem.mandatory && (
                                    <span className="ml-1 text-[#627B72] font-normal">
                                      (If applicable)
                                    </span>
                                  )}
                                </p>
                                {showTamil && (
                                  <p className="text-[11px] text-[#047857]">
                                    {docItem.labelTa}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`font-semibold whitespace-nowrap shrink-0 ${
                                  docItem.categorySlug === null
                                    ? 'text-[#627B72]'
                                    : inVault
                                    ? 'text-[#047857]'
                                    : 'text-[#B45309]'
                                }`}
                              >
                                {docItem.categorySlug === null
                                  ? 'Portal Form'
                                  : inVault
                                  ? 'In Vault'
                                  : 'Needed'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {msg.serviceGuide.phase2Supported && (
                      <div className="pt-2 border-t border-[#D6E5DD] flex justify-end">
                        <button
                          type="button"
                          onClick={() => onNavigate('esevai')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
                        >
                          Prepare in e-Sevai Assist
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {msg.uploadedDoc && (
                  <div className="mt-3 pt-3 border-t border-[#D6E5DD] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#415A51]">
                      Saved as: <strong>{msg.uploadedDoc.title}</strong> ·{' '}
                      {msg.uploadedDoc.categoryNameEn}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPreviewDocument(msg.uploadedDoc!.id)}
                      className="inline-flex items-center gap-1 text-[#059669] font-semibold hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview Document
                    </button>
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleAskQuestion} className="flex gap-2.5 pt-2">
            <input
              type="text"
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              placeholder="Ask about e-Sevai eligibility, guidelines, or documents (e.g. 'REV-103 Income Certificate')"
              className="flex-1 rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !userInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#022C22] disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Ask
            </button>
          </form>
        </div>

        {/* Active Single-Document Upload Card */}
        <div className="rounded-2xl border border-[#D6E5DD] bg-white p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#064E3B]">
                {guidance?.nextStep
                  ? `Upload Step ${guidance.nextStep.stepNumber}: ${guidance.nextStep.documentTitleEn}`
                  : 'Upload Another Civic Document'}
              </h3>
              <p className="text-xs text-[#627B72] mt-0.5">
                Accepted: PDF, JPG, JPEG, PNG · Max 10 MB · One document per upload
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadSyntheticSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#ECFDF5] whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              Use Synthetic Sample
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="mt-4 rounded-xl border-2 border-dashed border-[#CBE0D5] bg-[#F7FAF8] p-5 text-center">
            <input
              id="agent-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor="agent-file-input"
              className="cursor-pointer inline-flex flex-col items-center"
            >
              <UploadCloud className="w-7 h-7 text-[#059669]" aria-hidden="true" />
              <span className="mt-2 text-sm font-medium text-[#0D241C]">
                {selectedFile
                  ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                  : 'Choose 1 document file from your device'}
              </span>
              <span className="mt-1 text-xs text-[#627B72]">
                Do not upload real Aadhaar or bank documents during testing
              </span>
            </label>
          </div>

          {uploading && (
            <div className="mt-4">
              <div className="flex justify-between text-xs text-[#415A51] mb-1">
                <span>Encrypting & analyzing document...</span>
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

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleGuidedUpload}
              className="rounded-lg bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50 transition-colors"
            >
              {uploading ? 'Uploading...' : 'Upload & Confirm Document'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
