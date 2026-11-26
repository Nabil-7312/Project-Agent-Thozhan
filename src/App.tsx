import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import type { AppPage } from './types/vault.ts';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { AgentWorkspacePage } from './pages/AgentWorkspacePage.tsx';
import { ESevaiWorkspacePage } from './pages/ESevaiWorkspacePage.tsx';
import { UploadPage } from './pages/UploadPage.tsx';
import { WalletPage } from './pages/WalletPage.tsx';
import { PreviewPage } from './pages/PreviewPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function VaultRouter() {
  const {
    firebaseUser,
    profile,
    storageUsedBytes,
    loading,
    logout,
  } = useAuth();

  const [page, setPage] = useState<AppPage>('landing');
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [walletCategoryFilter, setWalletCategoryFilter] = useState('all');
  const [activeEsevaiSessionId, setActiveEsevaiSessionId] = useState<number | null>(
    null
  );
  const [returnToEsevai, setReturnToEsevai] = useState(false);
  const [uploadPreferredCategory, setUploadPreferredCategory] =
    useState<string>('auto');

  useEffect(() => {
    if (!loading && firebaseUser && profile) {
      if (!profile.onboardingCompleted && page === 'landing') {
        setPage('auth');
      } else if (profile.onboardingCompleted && page === 'auth') {
        setPage('dashboard');
      }
    }
    if (!loading && !firebaseUser) {
      if (
        page !== 'landing' &&
        page !== 'auth'
      ) {
        setPage('auth');
      }
    }
  }, [firebaseUser, loading, page, profile]);

  const handleNavigate = (nextPage: AppPage) => {
    if (nextPage === 'wallet') {
      setWalletCategoryFilter('all');
    }
    if (nextPage !== 'upload' && nextPage !== 'preview') {
      setReturnToEsevai(false);
      setUploadPreferredCategory('auto');
    }
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePreviewDocument = (docId: number, fromEsevai = false) => {
    setSelectedDocId(docId);
    setReturnToEsevai(fromEsevai);
    setPage('preview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadMissingDocument = (categorySlug: string) => {
    setUploadPreferredCategory(categorySlug || 'auto');
    setReturnToEsevai(true);
    setPage('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnToEsevai = () => {
    setReturnToEsevai(false);
    setUploadPreferredCategory('auto');
    setPage('esevai');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFilterCategory = (categorySlug: string) => {
    setWalletCategoryFilter(categorySlug);
    setReturnToEsevai(false);
    setPage('wallet');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#059669] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#064E3B]">
            Opening Agent Thozhan Vault...
          </p>
        </div>
      </div>
    );
  }

  if (page === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(firebaseUser)}
        onNavigate={handleNavigate}
      />
    );
  }

  if (page === 'auth' || !firebaseUser || !profile) {
    return <AuthPage onNavigate={handleNavigate} />;
  }

  return (
    <AppShell
      currentPage={page}
      onNavigate={handleNavigate}
      profile={profile}
      storageUsedBytes={storageUsedBytes}
      onSignOut={async () => {
        await logout();
        setActiveEsevaiSessionId(null);
        setReturnToEsevai(false);
        setPage('landing');
      }}
    >
      {page === 'dashboard' && (
        <DashboardPage
          onNavigate={handleNavigate}
          onPreviewDocument={(id) => handlePreviewDocument(id, false)}
          onFilterCategory={handleFilterCategory}
        />
      )}
      {page === 'agent' && (
        <AgentWorkspacePage
          onNavigate={handleNavigate}
          onPreviewDocument={(id) => handlePreviewDocument(id, false)}
        />
      )}
      {page === 'esevai' && (
        <ESevaiWorkspacePage
          activeSessionId={activeEsevaiSessionId}
          onSelectSessionId={setActiveEsevaiSessionId}
          onPreviewDocument={(id) => handlePreviewDocument(id, true)}
          onUploadMissingDocument={handleUploadMissingDocument}
        />
      )}
      {page === 'upload' && (
        <UploadPage
          onNavigate={handleNavigate}
          onPreviewDocument={(id) => handlePreviewDocument(id, returnToEsevai)}
          initialCategorySlug={uploadPreferredCategory}
          onReturnToEsevai={returnToEsevai ? handleReturnToEsevai : undefined}
        />
      )}
      {page === 'wallet' && (
        <WalletPage
          initialCategoryFilter={walletCategoryFilter}
          onNavigate={handleNavigate}
          onPreviewDocument={(id) => handlePreviewDocument(id, false)}
        />
      )}
      {page === 'preview' && (
        <PreviewPage
          documentId={selectedDocId}
          onNavigate={handleNavigate}
          onReturnToEsevai={returnToEsevai ? handleReturnToEsevai : undefined}
        />
      )}
      {page === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <VaultRouter />
    </AuthProvider>
  );
}

