import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch } from '@/utils/api';

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: 'admin' | 'encargado' | 'cajero';
  active: boolean;
  createdAt: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AUTH_USER_KEY = '@cremeria_auth_user';

const AuthContext = createContext<AuthContextType | null>(null);

async function loadStoredUser(): Promise<AuthUser | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

async function storeUser(user: AuthUser): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // storage failure is non-fatal
  }
}

async function clearStoredUser(): Promise<void> {
  try {
    await AsyncStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // storage failure is non-fatal
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      // 1. Hydrate from cache immediately so the auth gate can decide without waiting
      const cached = await loadStoredUser();
      if (!cancelled) {
        setUser(cached);
      }

      // 2. Always verify with the server — the session cookie may have expired
      try {
        const fresh = await apiFetch<AuthUser>('/api/auth/me');
        if (!cancelled) {
          setUser(fresh);
          await storeUser(fresh);
        }
      } catch (err: unknown) {
        // 401 means the session is gone — clear cached state so login is required
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          await clearStoredUser();
          if (!cancelled) setUser(null);
        }
        // Other errors (network down, 5xx) — keep the cached user so the app
        // can continue in an offline/degraded state; the next successful call
        // will refresh it.
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    await storeUser(data.user);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    await clearStoredUser();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
