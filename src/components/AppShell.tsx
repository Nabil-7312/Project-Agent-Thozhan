import React, { useState } from 'react';
import {
  Bot,
  FileSpreadsheet,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import type { AppPage, UserProfile } from '../types/vault.ts';
import { formatBytes } from '../lib/api.ts';

interface AppShellProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  profile: UserProfile;
  storageUsedBytes: number;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  page: AppPage;
  label: string;
  labelTa: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    page: 'dashboard',
    label: 'Dashboard',
    labelTa: 'முகப்பு',
    icon: LayoutDashboard,
  },
  {
    page: 'agent',
    label: 'Thozhan Assistant',
    labelTa: 'தோழன் உதவியாளர்',
    icon: Bot,
  },
  {
    page: 'esevai',
    label: 'e-Sevai Assist',
    labelTa: 'இ-சேவை உதவி',
    icon: FileSpreadsheet,
  },
  {
    page: 'upload',
    label: 'Upload Document',
    labelTa: 'ஆவணம் பதிவேற்றம்',
    icon: UploadCloud,
  },
  {
    page: 'wallet',
    label: 'Document Wallet',
    labelTa: 'ஆவணப் பெட்டகம்',
    icon: FolderLock,
  },
  {
    page: 'settings',
    label: 'Profile & Security',
    labelTa: 'சுயவிவரம் & பாதுகாப்பு',
    icon: Settings,
  },
];

const PAGE_TITLES: Record<AppPage, string> = {
  landing: 'Agent Thozhan',
  auth: 'Citizen Account',
  dashboard: 'Vault Overview',
  agent: 'AI Agent Workspace',
  esevai: 'e-Sevai Application Assistant',
  upload: 'Upload Document',
  wallet: 'Personal Document Wallet',
  preview: 'Document Preview',
  settings: 'Profile & Security Settings',
};

export function AppShell({
  currentPage,
  onNavigate,
  profile,
  storageUsedBytes,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const quotaPct = Math.min(
    100,
    Math.round((storageUsedBytes / Math.max(1, profile.storageQuotaBytes)) * 100)
  );

  const showTamil =
    profile.preferredLanguage === 'ta' ||
    profile.preferredLanguage === 'bilingual';

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between bg-[#064E3B] text-white">
      <div>
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              setMobileOpen(false);
            }}
            className="text-left text-lg font-bold tracking-tight text-white whitespace-nowrap"
          >
            Agent Thozhan
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-md p-1.5 text-white/80 hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="mt-4 px-3 space-y-1" aria-label="Vault navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              currentPage === item.page ||
              (currentPage === 'preview' && item.page === 'wallet');
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => {
                  onNavigate(item.page);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#059669] text-white'
                    : 'text-[#D1FAE5]/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {item.label}
                  {showTamil ? (
                    <span className="block text-[11px] font-normal text-[#A7F3D0]/85">
                      {item.labelTa}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 space-y-4 border-t border-white/10">
        <div className="rounded-lg bg-[#022C22]/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-[#D1FAE5]">
            <span>Private Vault Storage</span>
            <span className="font-mono tabular-nums">{quotaPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#34D399] transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-[#A7F3D0]/80 tabular-nums">
            {formatBytes(storageUsedBytes)} of {formatBytes(profile.storageQuotaBytes)}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">
              {profile.fullName}
            </p>
            <p className="text-xs text-[#A7F3D0]/75 truncate">
              {profile.district}, TN
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-lg p-2 text-[#D1FAE5]/80 hover:bg-white/10 hover:text-white transition-colors shrink-0"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7FAF8] text-[#0D241C]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#022C22]/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full">
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#D6E5DD] bg-white/95 backdrop-blur px-4 sm:px-8 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[#D6E5DD] p-2 text-[#064E3B] hover:bg-[#ECFDF5]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-[#627B72] truncate">
              <span>Vault</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#0D241C] truncate">
                {PAGE_TITLES[currentPage]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#415A51]">
              <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              Private Storage Active
            </span>
            {currentPage !== 'upload' && (
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#059669] px-4 py-2 text-sm font-medium text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
              >
                <UploadCloud className="w-4 h-4" aria-hidden="true" />
                Upload Document
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
