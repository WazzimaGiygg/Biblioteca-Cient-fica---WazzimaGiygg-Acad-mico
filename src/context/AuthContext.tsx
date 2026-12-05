import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testFirestoreConnection } from '../firebase/config';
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
  try {
    localStorage.setItem(
      COOKIE_STORAGE_KEY,
      JSON.stringify({ ...consent, timestamp: new Date().toISOString() }),
    );
    document.cookie = `ad_personalization=${
      consent.advertising ? 'enabled' : 'disabled'
    }; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Ignore storage errors
  }
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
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
          setNotifications([]);
          setAuthReady(true);
          return;
        }

        setUser(firebaseUser);
        setIsBanned(false);
        setBanReason(undefined);
        setIsAdmin(flags.isAdmin);
        setAuthReady(true);

        unsubNotifs = subscribeUserNotifications(firebaseUser.uid, (items) => {
          setNotifications(items);
        });
      } else {
        setUser(null);
        setIsAdmin(false);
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
