import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db, testFirestoreConnection } from '../firebase/config';
import {
  fetchUserAccessFlags,
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  signOutUser,
  subscribeUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../services/academicoService';
import type { CookieConsent, NotificationItem } from '../types/academico';

const COOKIE_STORAGE_KEY = 'academico_cookie_consent';

export function getStoredCookieConsent(): CookieConsent | null {
  try {
    const raw = localStorage.getItem(COOKIE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CookieConsent) : null;
  } catch {
    return null;
  }
}

export function storeCookieConsent(consent: CookieConsent): void {
  const stamped: CookieConsent = { ...consent, timestamp: new Date().toISOString() };
  try {
    localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(stamped));
    const secureFlag = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `ad_personalization=${
      consent.advertising ? 'enabled' : 'disabled'
    }; path=/; max-age=31536000; samesite=lax${secureFlag}`;
    document.cookie = `lgpd_analytics=${
      consent.analytics ? 'enabled' : 'disabled'
    }; path=/; max-age=31536000; samesite=lax${secureFlag}`;
  } catch {
    // Ignore storage errors
  }

  if (auth.currentUser) {
    void setDoc(
      doc(db, 'users', auth.currentUser.uid),
      { cookiePreferences: stamped },
      { merge: true },
    ).catch(() => {
      // Non-blocking consent sync
    });
  }
}

export async function revokeLgpdConsentAndClearLocalHistory(): Promise<void> {
  const revoked: CookieConsent = {
    essential: true,
    analytics: false,
    advertising: false,
    timestamp: new Date().toISOString(),
  };
  storeCookieConsent(revoked);

  try {
    const keysToClear = [
      'academico_reading_history_v1',
      'academico_scholar_alerts_v1',
      'academico_saved_articles',
      'academico_scholar_library_v1',
    ];
    for (const key of keysToClear) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }

  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        {
          cookiePreferences: revoked,
          lgpdRevokedAt: new Date().toISOString(),
        },
        { merge: true },
      );
    } catch {
      // Ignore transient Firestore error
    }
  }
}

export function buildLgpdPersonalDataExport(currentUser: User | null): string {
  const safeParse = (key: string): unknown => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const payload = {
    exportedAt: new Date().toISOString(),
    legalBasis: 'Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018, Art. 18, V)',
    portal: 'WazzimaGiygg Acadêmico (https://cientifico.wazzimagiygg.com/)',
    account: currentUser
      ? {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          emailVerified: currentUser.emailVerified,
        }
      : null,
    cookieConsent: getStoredCookieConsent(),
    savedLibrary: safeParse('academico_scholar_library_v1'),
    savedArticleIds: safeParse('academico_saved_articles'),
    researchAlerts: safeParse('academico_scholar_alerts_v1'),
    readingHistory: safeParse('academico_reading_history_v1'),
  };

  return JSON.stringify(payload, null, 2);
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isModerator: boolean;
  isBureaucrat: boolean;
  canViewModerationPanel: boolean;
  isBanned: boolean;
  banReason?: string;
  notifications: NotificationItem[];
  unreadCount: number;
  loginModalOpen: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  loginGoogle: () => Promise<void>;
  loginEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isModerator, setIsModerator] = useState(false);
  const [isBureaucrat, setIsBureaucrat] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | undefined>(undefined);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  useEffect(() => {
    let unsubNotifs: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubNotifs) {
        unsubNotifs();
        unsubNotifs = null;
      }

      if (firebaseUser) {
        const flags = await fetchUserAccessFlags(firebaseUser);
        if (flags.isBanned) {
          setUser(firebaseUser);
          setIsBanned(true);
          setBanReason(flags.banReason);
          setIsAdmin(false);
          setIsModerator(false);
          setIsBureaucrat(false);
          setNotifications([]);
          setAuthReady(true);
          return;
        }

        setUser(firebaseUser);
        setIsBanned(false);
        setBanReason(undefined);
        setIsAdmin(flags.isAdmin);
        setIsModerator(flags.isModerator);
        setIsBureaucrat(flags.isBureaucrat);
        setAuthReady(true);

        unsubNotifs = subscribeUserNotifications(firebaseUser.uid, (items) => {
          setNotifications(items);
        });
      } else {
        setUser(null);
        setIsAdmin(false);
        setIsModerator(false);
        setIsBureaucrat(false);
        setIsBanned(false);
        setBanReason(undefined);
        setNotifications([]);
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      if (unsubNotifs) unsubNotifs();
    };
  }, []);

  const loginGoogle = useCallback(async () => {
    const signedUser = await signInWithGoogle(getStoredCookieConsent());
    const flags = await fetchUserAccessFlags(signedUser);
    if (flags.isBanned) {
      setIsBanned(true);
      setBanReason(flags.banReason);
      await signOutUser();
      return;
    }
    setIsAdmin(flags.isAdmin);
    setIsModerator(flags.isModerator);
    setIsBureaucrat(flags.isBureaucrat);
    setLoginModalOpen(false);
  }, []);

  const loginEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmail(email, password);
    setLoginModalOpen(false);
  }, []);

  const registerEmail = useCallback(async (email: string, password: string) => {
    await registerWithEmail(email, password, getStoredCookieConsent());
    setLoginModalOpen(false);
  }, []);

  const logout = useCallback(async () => {
    await signOutUser();
    setUser(null);
    setIsAdmin(false);
    setIsModerator(false);
    setIsBureaucrat(false);
    setIsBanned(false);
    setBanReason(undefined);
    setNotifications([]);
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, lida: true } : n)));
    await markNotificationAsRead(id);
  }, []);

  const markAllAsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.lida).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, lida: true })));
    await markAllNotificationsAsRead(unreadIds);
  }, [notifications]);

  const unreadCount = notifications.filter((n) => !n.lida).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isModerator,
        isBureaucrat,
        canViewModerationPanel: isAdmin || isModerator || isBureaucrat,
        isBanned,
        banReason,
        notifications,
        unreadCount,
        loginModalOpen,
        openLoginModal: () => setLoginModalOpen(true),
        closeLoginModal: () => setLoginModalOpen(false),
        loginGoogle,
        loginEmail,
        registerEmail,
        logout,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
