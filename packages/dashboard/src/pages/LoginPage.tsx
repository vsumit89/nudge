import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { api, googleSignInUrl } from '../api';
import { GoogleIcon } from '../components/GoogleIcon';
import { Logo } from '../components/Logo';

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Try again when you're ready.",
  state: 'That sign-in link expired. Please try again.',
  unverified: "Your Google account's email isn't verified yet.",
  failed: "Google couldn't confirm your sign-in. Please try again.",
};

/** Only paths on this site, so a crafted link can't send people elsewhere. */
function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/';
}

export function LoginPage() {
  const [params] = useSearchParams();
  const [signedIn, setSignedIn] = useState(false);
  const code = params.get('error');
  const next = safeNext(params.get('next'));

  useEffect(() => {
    api.getMe().then(
      () => setSignedIn(true),
      () => {} // not signed in: stay here
    );
  }, []);

  if (signedIn) return <Navigate to={next} replace />;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-16 items-center px-8 max-md:px-5">
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-5 pb-24 pt-8">
        <div className="flex w-full max-w-[360px] animate-card-in flex-col gap-6 text-center">
          <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight">Sign in to Nudge</h1>
          {code && (
            <p role="alert" className="rounded-md bg-destructive-tint px-3.5 py-2.5 text-[13px] text-destructive">
              {ERRORS[code] ?? ERRORS.failed}
            </p>
          )}
          <Button variant="dark" className="w-full" asChild>
            <a href={googleSignInUrl(next)}>
              <span className="grid h-6 w-6 place-items-center rounded-sm bg-card">
                <GoogleIcon />
              </span>
              Continue with Google
            </a>
          </Button>
        </div>
      </main>
    </div>
  );
}
