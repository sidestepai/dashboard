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
import { onReauthRequired } from './reauth-bus';

export interface User {
  sub: string | number;
  name?: string;
  email?: string;
}

/** The instance/workspace the token is scoped to (from the access token). */
export interface Connection {
  instanceOrigin: string | null;
  instanceId: number | null;
  workspaceId: number | null;
  workspaceGuid: string | null;
  role: string | null;
  sub: string | null;
}

type Status = 'loading' | 'authenticated' | 'anonymous';

interface SessionResponse {
  authenticated: boolean;
  user?: User | null;
  connection?: Connection | null;
}

interface AuthState {
  status: Status;
  user: User | null;
  connection: Connection | null;
  signIn: () => void;
  signOut: () => Promise<void>;
  /** Mark the session dead locally (e.g. after a reauth_required response). */
  setUnauthenticated: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);

  const refresh = useCallback(async () => {
    try {
      const session = await apiGet<SessionResponse>('/api/session');
      if (session.authenticated) {
        setUser(session.user ?? null);
        setConnection(session.connection ?? null);
        setStatus('authenticated');
      } else {
        setUser(null);
        setConnection(null);
        setStatus('anonymous');
      }
    } catch {
      setUser(null);
      setConnection(null);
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
    setConnection(null);
    setStatus('anonymous');
  }, []);

  const setUnauthenticated = useCallback(() => {
    setUser(null);
    setConnection(null);
    setStatus('anonymous');
  }, []);

  // A dead-session signal from any proxied data call flips state to anonymous.
  useEffect(() => onReauthRequired(setUnauthenticated), [setUnauthenticated]);

  const value = useMemo<AuthState>(
    () => ({ status, user, connection, signIn, signOut, setUnauthenticated }),
    [status, user, connection, signIn, signOut, setUnauthenticated],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
