import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { MeResponse } from '@nudge/shared';
import { api, ApiError } from './api';
import { Loading } from './components/Loading';

interface Session {
  me: MeResponse;
  isAdmin: boolean;
  canReview: boolean;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}

/** Loads who is signed in, and sends everyone else to the login page. The API enforces roles; these flags only shape the UI. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const refresh = async () => {
    try {
      setMe(await api.getMe());
      setError(null);
    } catch (err) {
      setError(err as Error);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  if (error instanceof ApiError && error.status === 401) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (!me) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        {error ? (
          <p role="alert" className="text-sm text-destructive">Can't reach the Nudge API. Is it running?</p>
        ) : (
          <Loading label="checking who you are" />
        )}
      </main>
    );
  }

  const role = me.org?.role;
  return (
    <SessionContext.Provider
      value={{ me, isAdmin: role === 'Admin', canReview: role === 'Admin' || role === 'Reviewer', refresh }}
    >
      {children}
    </SessionContext.Provider>
  );
}
