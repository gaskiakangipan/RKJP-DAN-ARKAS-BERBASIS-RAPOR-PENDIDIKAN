import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../services/firebase';
import { fetchSchoolById, fetchUserSchools, getOrCreateUserProfile, updateActiveSchoolId } from '../services/db';
import type { SchoolProfile, UserProfile } from '../types/askia';

const SUPER_ADMIN_EMAIL = 'gaskiakangipan@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  schools: SchoolProfile[];
  activeSchool: SchoolProfile | null;
  authReady: boolean;
  authError: string | null;
  authErrorCode: string | null;
  signingIn: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshSchools: (selectId?: string) => Promise<void>;
  selectSchool: (schoolId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [schools, setSchools] = useState<SchoolProfile[]>([]);
  const [activeSchool, setActiveSchool] = useState<SchoolProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadUserWorkspace = async (user: User) => {
    const isSuper = Boolean(user.emailVerified && user.email === SUPER_ADMIN_EMAIL);
    const prof = await getOrCreateUserProfile(
      user.uid,
      user.email || '',
      user.displayName || '',
      user.photoURL || '',
      isSuper,
    );
    setProfile(prof);

    const list = await fetchUserSchools(user.uid, isSuper || prof.role === 'super_admin');
    setSchools(list);

    if (prof.schoolId) {
      const inList = list.find((s) => s.id === prof.schoolId);
      if (inList) {
        setActiveSchool(inList);
      } else {
        try {
          const direct = await fetchSchoolById(prof.schoolId);
          setActiveSchool(direct);
          if (direct && !list.some((s) => s.id === direct.id)) {
            setSchools([direct, ...list]);
          }
        } catch {
          setActiveSchool(list[0] || null);
        }
      }
    } else {
      setActiveSchool(list[0] || null);
    }
  };

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthError(null);
      setAuthErrorCode(null);
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setSchools([]);
        setActiveSchool(null);
        setAuthReady(true);
        return;
      }
      try {
        await loadUserWorkspace(user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Gagal memuat profil pengguna.');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const loginWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setAuthErrorCode(code || null);

      if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
        setAuthErrorCode('auth/unauthorized-domain');
        setAuthError(
          `Domain "${window.location.hostname}" belum terdaftar di Authorized Domains Firebase Authentication.`,
        );
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setAuthError('Jendela login ditutup sebelum proses selesai. Silakan coba kembali.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError('Browser memblokir jendela popup login. Izinkan popup untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
        setAuthError('Metode login Google belum diaktifkan pada proyek Firebase Anda.');
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setAuthError('Koneksi jaringan terganggu saat menghubungi layanan login Google.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const refreshSchools = async (selectId?: string) => {
    if (!firebaseUser || !profile) return;
    const isSuper = Boolean(firebaseUser.emailVerified && firebaseUser.email === SUPER_ADMIN_EMAIL) || profile.role === 'super_admin';
    const list = await fetchUserSchools(firebaseUser.uid, isSuper);
    setSchools(list);
    if (selectId) {
      const found = list.find((s) => s.id === selectId) || (await fetchSchoolById(selectId));
      if (found) {
        setActiveSchool(found);
        setProfile({ ...profile, schoolId: found.id });
      }
    } else if (activeSchool) {
      const refreshed = list.find((s) => s.id === activeSchool.id);
      if (refreshed) setActiveSchool(refreshed);
    } else if (list[0]) {
      setActiveSchool(list[0]);
    }
  };

  const selectSchool = async (schoolId: string) => {
    if (!firebaseUser || !profile) return;
    const found = schools.find((s) => s.id === schoolId);
    if (found) {
      setActiveSchool(found);
      setProfile({ ...profile, schoolId });
      await updateActiveSchoolId(firebaseUser.uid, schoolId);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        schools,
        activeSchool,
        authReady,
        authError,
        authErrorCode,
        signingIn,
        loginWithGoogle,
        logout,
        refreshSchools,
        selectSchool,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
