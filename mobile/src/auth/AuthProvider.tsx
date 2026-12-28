import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { login as apiLogin, logout as apiLogout, me, type User } from '@/api/auth';
import { ApiError } from '@/api/client';

import { loadToken, setToken, setUnauthorizedHandler } from './token';

type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: User | null }; // user null: token present but not yet confirmed (offline)

type Auth = {
  state: AuthState;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  // Any 401 anywhere: the session is gone. Drop the token and show the login screen.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void setToken(null);
      setState({ status: 'signedOut' });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const token = await loadToken();
      if (!alive) return;
      if (!token) {
        setState({ status: 'signedOut' });
        return;
      }
      setState({ status: 'signedIn', user: null });
      try {
        const user = await me();
        if (alive) setState({ status: 'signedIn', user });
      } catch (e) {
        // 401 is handled by the unauthorized handler; offline keeps the stored session.
        if (!(e instanceof ApiError) || e.status !== 401) return;
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const res = await apiLogin(username, password);
    await setToken(res.token);
    setState({ status: 'signedIn', user: res.user });
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // offline: the server session expires on its own
    }
    await setToken(null);
    setState({ status: 'signedOut' });
  }, []);

  const value = useMemo(() => ({ state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(AuthContext);
  if (!a) throw new Error('useAuth outside AuthProvider');
  return a;
}
