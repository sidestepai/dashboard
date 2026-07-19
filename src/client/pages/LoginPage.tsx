/**
 * Login page. A single "Sign in with Xano" action — no signup, no password
 * fields. Login and consent are hosted by Xano; this page only kicks off the
 * BFF-driven OAuth flow and surfaces any error returned to `/?error=…`.
 */
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth-context';
import { Wordmark } from '../components/Wordmark';

const ERROR_MESSAGES: Record<string, string> = {
  state_mismatch: 'Your sign-in session expired. Please try again.',
  exchange_failed: "Couldn't complete sign-in with Xano. Please try again.",
  registration_failed: "Couldn't register this app with Xano. Check your connection and retry.",
  invalid_callback: 'The sign-in response was incomplete. Please try again.',
  no_client: 'This app is not registered yet. Please try again.',
};

export function LoginPage() {
  const { signIn } = useAuth();
  const [params] = useSearchParams();
  const error = params.get('error');
  const message = error ? (ERROR_MESSAGES[error] ?? 'Sign-in failed. Please try again.') : null;

  return (
    <div className="flex h-full items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-midnight/50 p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Wordmark className="text-2xl" />
          <p className="text-sm text-slate-400">A local, code-first dashboard for Xano.</p>
        </div>

        {message && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          >
            {message}
          </div>
        )}

        <button
          type="button"
          onClick={signIn}
          className="w-full cursor-pointer rounded-lg bg-accent px-4 py-2.5 font-medium text-ink transition hover:bg-accent-deep hover:text-white"
        >
          Sign in with Xano
        </button>

        <p className="mt-4 text-center text-xs text-slate-500">
          You'll be redirected to Xano to authorize this app. Credentials stay on
          your machine.
        </p>
      </div>
    </div>
  );
}
