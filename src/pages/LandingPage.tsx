import { useState } from 'react';
import {
  ArrowRight,
  Bot,
  FileCheck2,
  FolderLock,
  ShieldCheck,
} from 'lucide-react';
import type { AppPage } from '../types/vault.ts';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (page: AppPage) => void;
}

export function LandingPage({ isAuthenticated, onNavigate }: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const primaryAction = () => {
    onNavigate(isAuthenticated ? 'dashboard' : 'auth');
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#0D241C] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#D6E5DD] bg-white/95 backdrop-blur">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#064E3B] whitespace-nowrap shrink-0"
          >
            Agent Thozhan
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#415A51]"
            aria-label="Landing navigation"
          >
            <a
              href="#workflow"
              className="hover:text-[#064E3B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#documents"
              className="hover:text-[#064E3B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Documents
            </a>
            <a
              href="#security"
              className="hover:text-[#064E3B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="hover:text-[#064E3B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Account' : 'Sign In'}
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="rounded-lg bg-[#059669] px-4 py-2 text-sm font-medium text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Vault' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#047857]">
                Tamil Nadu Citizen Document Wallet · வணக்கம்
              </p>
              <h1 className="mt-3 text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-[#064E3B] [text-wrap:balance]">
                One calm, private vault for every civic document.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#415A51] max-w-[58ch]">
                Agent Thozhan helps Tamil Nadu citizens collect, organize, and safely store certificates one document at a time — in plain English and Tamil-friendly guidance, with zero public file links.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#022C22] transition-colors whitespace-nowrap"
                >
                  {isAuthenticated ? 'Go to My Vault' : 'Create Private Vault'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a
                  href="#workflow"
                  className="rounded-lg border border-[#D6E5DD] bg-white px-5 py-3 text-sm font-medium text-[#0D241C] hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
                >
                  See How It Works
                </a>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#627B72]">
                <span>PDF, JPG, JPEG, PNG</span>
                <span aria-hidden="true">·</span>
                <span>Private Owner-Only Storage</span>
                <span aria-hidden="true">·</span>
                <span>Bilingual English & Tamil Support</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-[#D6E5DD] bg-[#E8F5EE]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_document_vault_1795707867514.jpg"
                    alt="Serene modern archive desk with organized document folders and laptop"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#ECFDF5]">
                    <FolderLock className="w-12 h-12 text-[#064E3B]" />
                    <p className="mt-3 text-base font-semibold text-[#064E3B]">
                      Agent Thozhan Smart Document Vault
                    </p>
                    <p className="mt-1 text-sm text-[#415A51]">
                      Private citizen records protected in isolated storage
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Capability Strip Below Hero */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-[#D6E5DD] pt-8">
            <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
              <Bot className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-[#0D241C]">
                Guided One-by-One Upload
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#415A51]">
                Asks for one certificate at a time and explains clearly why it is needed.
              </p>
            </div>
            <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
              <FileCheck2 className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-[#0D241C]">
                OCR & Smart Categorization
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#415A51]">
                Automatically groups Income, Nativity, Community, Education, and Patta files.
              </p>
            </div>
            <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
              <FolderLock className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-[#0D241C]">
                Zero Public File URLs
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#415A51]">
                Files stay inside private storage and open only through short-lived signed links.
              </p>
            </div>
            <div className="rounded-xl border border-[#D6E5DD] bg-white p-5">
              <ShieldCheck className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-semibold text-[#0D241C]">
                Citizen Consent Control
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#415A51]">
                Manage storage, OCR, and AI preferences or delete any file permanently anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section
          id="workflow"
          className="border-t border-[#D6E5DD] bg-white py-14"
        >
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#064E3B]">
                Built for clarity, even on your first smartphone upload
              </h2>
              <p className="mt-2 text-sm text-[#415A51]">
                No cluttered menus or technical jargon. Follow four simple steps to keep every family certificate ready whenever you need it.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  step: '01. Sign In & Consent',
                  body: 'Sign in with Google, pick your Tamil Nadu district, and choose English or Tamil-friendly guidance.',
                },
                {
                  step: '02. Guided Collection',
                  body: 'Thozhan Assistant requests one document at a time and checks file format and size before saving.',
                },
                {
                  step: '03. Private Vault Storage',
                  body: 'Your file is verified for authentic PDF/JPG/PNG headers and saved strictly under your personal account.',
                },
                {
                  step: '04. Preview & Manage',
                  body: 'Search, filter, preview inline with expiring access links, confirm verification, or delete anytime.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-6"
                >
                  <h3 className="text-base font-semibold text-[#064E3B]">
                    {item.step}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#415A51]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Supported Documents & Security Section */}
        <section id="documents" className="max-w-[1200px] mx-auto px-6 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 rounded-2xl border border-[#D6E5DD] bg-white p-8">
              <h2 className="text-xl font-bold text-[#064E3B]">
                Supported Tamil Nadu Citizen Categories
              </h2>
              <p className="mt-1.5 text-sm text-[#415A51]">
                Every uploaded PDF, JPG, JPEG, or PNG is automatically sorted into clear folders.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                {[
                  ['Identity & Citizen ID', 'அடையாள ஆவணங்கள்'],
                  ['Residence & Nativity', 'இருப்பிட மற்றும் பூர்வீக சான்றிதழ்'],
                  ['Income & Revenue', 'வருமான சான்றிதழ்'],
                  ['Community Certificate', 'சமூக சான்றிதழ்'],
                  ['Education & Marksheets', 'கல்வி சான்றிதழ்கள்'],
                  ['Land & Patta Records', 'பட்டா / நில ஆவணங்கள்'],
                ].map(([en, ta]) => (
                  <div
                    key={en}
                    className="rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] px-4 py-3"
                  >
                    <p className="font-medium text-[#0D241C]">{en}</p>
                    <p className="text-xs text-[#047857] mt-0.5">{ta}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              id="security"
              className="lg:col-span-5 rounded-2xl border border-[#D6E5DD] bg-[#064E3B] text-white p-8"
            >
              <h2 className="text-xl font-bold">
                Privacy & Security Safeguards
              </h2>
              <ul className="mt-5 space-y-3.5 text-sm text-[#D1FAE5]">
                <li>
                  <strong className="text-white">Owner-Only Isolation:</strong>{' '}
                  Every database record and file path is strictly bound to your authenticated user ID.
                </li>
                <li>
                  <strong className="text-white">Expiring Signed Preview:</strong>{' '}
                  Documents open via 120-second signed tokens — never public links.
                </li>
                <li>
                  <strong className="text-white">Graceful Offline Fallback:</strong>{' '}
                  Your documents store reliably even if external AI services are unavailable.
                </li>
                <li>
                  <strong className="text-white">Safe Phase 1 Testing:</strong>{' '}
                  Built-in synthetic test document generator lets you verify everything without real Aadhaar or bank files.
                </li>
              </ul>
              <button
                type="button"
                onClick={primaryAction}
                className="mt-7 w-full rounded-lg bg-[#059669] px-5 py-3 text-sm font-semibold text-white hover:bg-[#047857] transition-colors"
              >
                {isAuthenticated ? 'Enter Document Vault' : 'Sign In & Try With Synthetic Docs'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D6E5DD] bg-white py-6">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#627B72]">
          <span>Agent Thozhan · Smart Document Vault (Phase 1)</span>
          <span>Use synthetic test documents only during evaluation.</span>
        </div>
      </footer>
    </div>
  );
}
