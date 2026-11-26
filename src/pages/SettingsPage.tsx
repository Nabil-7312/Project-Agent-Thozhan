import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatBytes, formatShortDate } from '../lib/api.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

const DISTRICTS = [
  'Chennai',
  'Coimbatore',
  'Madurai',
  'Tiruchirappalli',
  'Salem',
  'Tirunelveli',
  'Erode',
  'Vellore',
  'Thanjavur',
  'Thoothukudi',
  'Kanchipuram',
  'Chengalpattu',
  'Tiruppur',
  'Dindigul',
  'Cuddalore',
  'Kanyakumari',
];

const CONSENT_LABELS: Record<
  'vault_storage' | 'ocr_processing' | 'ai_classification',
  { title: string; description: string }
> = {
  vault_storage: {
    title: 'Private Document Storage',
    description:
      'Allows Agent Thozhan to store your encrypted files inside owner-only private storage.',
  },
  ocr_processing: {
    title: 'Document Text Indexing (OCR)',
    description:
      'Reads visible document headings so you can search and verify certificates quickly.',
  },
  ai_classification: {
    title: 'Smart Category Classification',
    description:
      'Automatically suggests Tamil Nadu citizen document categories using AI when available.',
  },
};

export function SettingsPage() {
  const {
    profile,
    consents,
    storageUsedBytes,
    getFreshToken,
    refreshProfile,
  } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('Chennai');
  const [preferredLanguage, setPreferredLanguage] = useState<
    'en' | 'ta' | 'bilingual'
  >('bilingual');

  const [savingProfile, setSavingProfile] = useState(false);
  const [updatingConsent, setUpdatingConsent] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearingVault, setClearingVault] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone || '');
      setDistrict(profile.district);
      setPreferredLanguage(profile.preferredLanguage);
    }
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await apiFetch('/api/profile', token, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          district,
          preferredLanguage,
          onboardingCompleted: true,
        }),
      });
      await refreshProfile();
      setNotice('Citizen profile updated successfully.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleConsent = async (
    consentType: 'vault_storage' | 'ocr_processing' | 'ai_classification',
    nextValue: boolean
  ) => {
    setUpdatingConsent(consentType);
    setErrorMsg(null);
    setNotice(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      await apiFetch('/api/consents', token, {
        method: 'POST',
        body: JSON.stringify({ consentType, granted: nextValue }),
      });
      await refreshProfile();
      setNotice('Consent preferences updated.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update consent.'
      );
    } finally {
      setUpdatingConsent(null);
    }
  };

  const handleClearAllDocuments = async () => {
    setClearingVault(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired.');
      const res = await apiFetch<{ deletedCount: number }>(
        '/api/documents',
        token,
        { method: 'DELETE' }
      );
      await refreshProfile();
      setClearModalOpen(false);
      setNotice(
        `Removed ${res.deletedCount} document(s) permanently from your private vault.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to clear documents.'
      );
    } finally {
      setClearingVault(false);
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {notice && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#064E3B] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Citizen Profile Form */}
      <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 sm:p-8">
        <h1 className="text-xl font-bold text-[#064E3B]">
          Citizen Profile & Preferences
        </h1>
        <p className="text-sm text-[#415A51] mt-1">
          Manage your name, Tamil Nadu district, and assistant language settings.
        </p>

        <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-name"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Verified Email
              </label>
              <input
                id="settings-email"
                type="email"
                disabled
                value={profile.email}
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-[#F7FAF8] px-3.5 py-2.5 text-sm text-[#627B72]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-district"
                className="block text-sm font-medium text-[#0D241C]"
              >
                District
              </label>
              <select
                id="settings-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-phone"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Phone Number
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-lang"
              className="block text-sm font-medium text-[#0D241C]"
            >
              Assistant Language Preference
            </label>
            <select
              id="settings-lang"
              value={preferredLanguage}
              onChange={(e) =>
                setPreferredLanguage(e.target.value as 'en' | 'ta' | 'bilingual')
              }
              className="mt-1.5 w-full sm:max-w-md rounded-lg border border-[#D6E5DD] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
            >
              <option value="bilingual">Simple English + Tamil Friendly</option>
              <option value="en">Simple English Only</option>
              <option value="ta">Tamil-First Friendly Labels</option>
            </select>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50 transition-colors"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Consent Governance */}
      <section className="rounded-2xl border border-[#D6E5DD] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <Lock className="w-5 h-5 text-[#064E3B]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#064E3B]">
            Consent & Privacy Controls
          </h2>
        </div>
        <p className="text-sm text-[#415A51] mt-1">
          Every consent change is recorded with a timestamp in PostgreSQL.
        </p>

        <div className="mt-5 divide-y divide-[#D6E5DD]">
          {(
            ['vault_storage', 'ocr_processing', 'ai_classification'] as const
          ).map((type) => {
            const record = consents.find((c) => c.consentType === type);
            const granted = record ? record.granted : true;
            const info = CONSENT_LABELS[type];
            return (
              <div
                key={type}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0D241C]">
                    {info.title}
                  </p>
                  <p className="text-xs text-[#415A51] mt-0.5">
                    {info.description}
                  </p>
                  {record && (
                    <p className="text-[11px] text-[#627B72] mt-1 tabular-nums">
                      {granted
                        ? `Granted on ${formatShortDate(record.grantedAt)}`
                        : `Revoked on ${formatShortDate(
                            record.revokedAt || record.grantedAt
                          )}`}
                      {' · '}Policy {record.policyVersion}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={updatingConsent === type}
                  onClick={() => handleToggleConsent(type, !granted)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    granted
                      ? 'bg-[#ECFDF5] border border-[#059669]/40 text-[#064E3B] hover:bg-[#D1FAE5]'
                      : 'bg-[#064E3B] text-white hover:bg-[#022C22]'
                  }`}
                >
                  {updatingConsent === type
                    ? 'Updating...'
                    : granted
                    ? 'Enabled (Turn Off)'
                    : 'Disabled (Enable)'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Vault Data Deletion */}
      <section className="rounded-2xl border border-[#FECACA] bg-white p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-bold text-[#991B1B]">
                Clear All Vault Documents
              </h2>
              <p className="text-xs text-[#415A51] mt-1 tabular-nums">
                Currently using {formatBytes(storageUsedBytes)} of{' '}
                {formatBytes(profile.storageQuotaBytes)}. Clearing permanently deletes every stored file and metadata entry for your account.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Delete All Files
          </button>
        </div>
      </section>

      <ConfirmModal
        open={clearModalOpen}
        title="Delete All Vault Documents"
        description="This will permanently erase every document file and metadata record in your personal Agent Thozhan vault. This action cannot be undone."
        confirmLabel="Yes, Delete All"
        danger
        busy={clearingVault}
        onConfirm={handleClearAllDocuments}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
