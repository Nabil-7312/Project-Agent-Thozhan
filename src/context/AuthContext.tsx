import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiFetch } from '../lib/api.ts';
import type { ConsentRecord, UserProfile } from '../types/vault.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  idToken: string | null;
  profile: UserProfile | null;
  consents: ConsentRecord[];
  storageUsedBytes: number;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [storageUsedBytes, setStorageUsedBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncProfileWithBackend = useCallback(async (token: string) => {
    const data = await apiFetch<{
      profile: UserProfile;
      consents: ConsentRecord[];
      storageUsedBytes: number;
    }>('/api/profile', token);
    setProfile(data.profile);
    setConsents(data.consents);
    setStorageUsedBytes(data.storageUsedBytes);
  }, []);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setIdToken(null);
        setProfile(null);
        setConsents([]);
        setStorageUsedBytes(0);
        setLoading(false);
        return;
      }

      try {
        const token = await user.getIdToken();
        setIdToken(token);
        await syncProfileWithBackend(token);
      } catch (err) {
        console.error('Failed to initialize session:', err);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to load your citizen vault profile.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncProfileWithBackend]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setIdToken(token);
      await syncProfileWithBackend(token);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.';
      setAuthError(message);
      throw err;
    }
  }, [syncProfileWithBackend]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setIdToken(null);
    setProfile(null);
    setConsents([]);
    setStorageUsedBytes(0);
  }, []);

  const getFreshToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    const token = await auth.currentUser.getIdToken();
    setIdToken(token);
    return token;
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = await getFreshToken();
    if (!token) return;
    await syncProfileWithBackend(token);
  }, [getFreshToken, syncProfileWithBackend]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        idToken,
        profile,
        consents,
        storageUsedBytes,
        loading,
        authError,
        signInWithGoogle,
        logout,
        refreshProfile,
        getFreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
