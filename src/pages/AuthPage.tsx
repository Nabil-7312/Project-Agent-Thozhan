import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { AppPage } from '../types/vault.ts';

const TAMIL_NADU_DISTRICTS = [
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

interface AuthPageProps {
  onNavigate: (page: AppPage) => void;
}

export function AuthPage({ onNavigate }: AuthPageProps) {
  const {
    firebaseUser,
    profile,
    authError,
    signInWithGoogle,
    getFreshToken,
    refreshProfile,
    logout,
  } = useAuth();

  const [signingIn, setSigningIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('Chennai');
  const [preferredLanguage, setPreferredLanguage] = useState<
    'en' | 'ta' | 'bilingual'
  >('bilingual');
  const [consentVault, setConsentVault] = useState(true);
  const [consentOcr, setConsentOcr] = useState(true);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
      setDistrict(profile.district || 'Chennai');
      setPreferredLanguage(profile.preferredLanguage || 'bilingual');
    }
  }, [profile]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!consentVault) {
      setErrorMsg(
        'Please confirm Private Vault Storage consent so we can save your documents.'
      );
      return;
    }

    setSaving(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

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

      await apiFetch('/api/consents', token, {
        method: 'POST',
        body: JSON.stringify({
          consentType: 'vault_storage',
          granted: consentVault,
        }),
      });

      await apiFetch('/api/consents', token, {
        method: 'POST',
        body: JSON.stringify({
          consentType: 'ocr_processing',
          granted: consentOcr,
        }),
      });

      await refreshProfile();
      onNavigate('dashboard');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save registration details.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex flex-col justify-between p-6">
      <div className="max-w-5xl w-full mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#064E3B] hover:underline underline-offset-4"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Agent Thozhan Home
        </button>
      </div>

      <div className="max-w-xl w-full mx-auto my-8 rounded-2xl border border-[#D6E5DD] bg-white p-8">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/thozhan_assistant_emblem_1795707866908.jpg"
            alt="Agent Thozhan emblem"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-lg object-cover border border-[#D6E5DD]"
          />
          <div>
            <h1 className="text-xl font-bold text-[#064E3B]">
              {firebaseUser
                ? 'Complete Your Citizen Profile'
                : 'Sign In or Register'}
            </h1>
            <p className="text-xs text-[#627B72]">
              Agent Thozhan Smart Document Vault · தமிழ்நாடு குடிமக்கள் பெட்டகம்
            </p>
          </div>
        </div>

        {(errorMsg || authError) && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            {errorMsg || authError}
          </div>
        )}

        {!firebaseUser ? (
          <div className="mt-6 space-y-5">
            <p className="text-sm leading-relaxed text-[#415A51]">
              Sign in securely with your Google account to create your isolated Document Vault. New users are automatically guided through profile setup and privacy consent.
            </p>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 rounded-lg bg-[#064E3B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#022C22] transition-colors disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              {signingIn ? 'Connecting Google Account...' : 'Continue with Google'}
            </button>

            <div className="rounded-xl border border-[#D6E5DD] bg-[#F7FAF8] p-4 text-xs leading-relaxed text-[#415A51]">
              <p className="font-semibold text-[#064E3B]">
                Safe Testing Reminder
              </p>
              <p className="mt-1">
                Do not upload real Aadhaar, bank, or sensitive identity cards during testing. Once signed in, you can generate safe synthetic test documents inside the Upload workspace.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCompleteOnboarding} className="mt-6 space-y-4">
            <div className="rounded-lg bg-[#ECFDF5] px-4 py-2.5 text-xs text-[#064E3B] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                Signed in as {firebaseUser.email}
              </span>
              <button
                type="button"
                onClick={logout}
                className="text-xs font-medium underline hover:text-[#022C22] shrink-0"
              >
                Switch account
              </button>
            </div>

            <div>
              <label
                htmlFor="reg-fullname"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Full Name (முழுப் பெயர்)
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., K. Aravindhan"
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-district"
                  className="block text-sm font-medium text-[#0D241C]"
                >
                  Tamil Nadu District
                </label>
                <select
                  id="reg-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
                >
                  {TAMIL_NADU_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-[#0D241C]"
                >
                  Phone (Optional)
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-lang"
                className="block text-sm font-medium text-[#0D241C]"
              >
                Preferred Assistant Language
              </label>
              <select
                id="reg-lang"
                value={preferredLanguage}
                onChange={(e) =>
                  setPreferredLanguage(
                    e.target.value as 'en' | 'ta' | 'bilingual'
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-[#D6E5DD] bg-white px-3.5 py-2.5 text-sm text-[#0D241C] focus:border-[#059669] focus:outline-none"
              >
                <option value="bilingual">Simple English + Tamil (பரிந்துரைக்கப்பட்டது)</option>
                <option value="en">Simple English Only</option>
                <option value="ta">Tamil-First Friendly Labels</option>
              </select>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#D6E5DD]">
              <label className="flex items-start gap-2.5 text-xs text-[#415A51] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentVault}
                  onChange={(e) => setConsentVault(e.target.checked)}
                  className="mt-0.5 rounded border-[#D6E5DD] text-[#059669] focus:ring-[#059669]"
                />
                <span>
                  I consent to storing my uploaded documents in my private, owner-only Document Vault (required).
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#415A51] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentOcr}
                  onChange={(e) => setConsentOcr(e.target.checked)}
                  className="mt-0.5 rounded border-[#D6E5DD] text-[#059669] focus:ring-[#059669]"
                />
                <span>
                  Allow Agent Thozhan OCR & AI classification to auto-organize my document categories (optional; can be turned off anytime).
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#059669] px-5 py-3 text-sm font-semibold text-white hover:bg-[#047857] transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving Citizen Profile...' : 'Save & Open Document Vault'}
            </button>
          </form>
        )}
      </div>

      <p className="text-center text-xs text-[#627B72]">
        Protected by Firebase Authentication & Cloud SQL PostgreSQL
      </p>
    </div>
  );
}
