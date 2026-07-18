/**
 * Auth state for the SPA. Resolves the session from the BFF on mount and
 * exposes sign-in (top-level navigation to the BFF's /oauth/login) and sign-out.
 * Any API call that reports `reauth_required` flips state back to anonymous.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiGet, apiPost } from './api';

export interface User {
  sub: string | number;
  name?: string;
  email?: string;
}

type Status = 'loading' | 'authenticated' | 'anonymous';

interface SessionResponse {
  authenticated: boolean;
  user?: User;
}

interface AuthState {
  status: Status;
  user: User | null;
  signIn: () => void;
  signOut: () => Promise<void>;
  /** Mark the session dead locally (e.g. after a reauth_required response). */
  setUnauthenticated: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);

  const refresh = useCallback(async () => {
    try {
      const session = await apiGet<SessionResponse>('/api/session');
      if (session.authenticated) {
        setUser(session.user ?? null);
        setStatus('authenticated');
      } else {
        setUser(null);
        setStatus('anonymous');
      }
    } catch {
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(() => {
    // Top-level navigation so the BFF can 302 out to Xano's hosted login.
    window.location.href = '/oauth/login';
  }, []);

  const signOut = useCallback(async () => {
    await apiPost('/oauth/logout').catch(() => {});
    setUser(null);
    setStatus('anonymous');
  }, []);

  const setUnauthenticated = useCallback(() => {
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, signIn, signOut, setUnauthenticated }),
    [status, user, signIn, signOut, setUnauthenticated],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
