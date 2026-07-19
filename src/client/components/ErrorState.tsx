/**
 * Error panel for a failed data read. Recognizes a 403 (insufficient scope) and
 * points the user at reconnecting to grant the missing permission, since that's
 * the most likely cause after the object browser's scopes were widened.
 */
import { ApiError } from '../lib/api';

export function errorMessage(error: unknown): { message: string; forbidden: boolean } {
  const forbidden = error instanceof ApiError && error.status === 403;
  if (forbidden) {
    return {
      forbidden,
      message:
        'Access denied. Your connection may be missing a read permission — sign out and back in to grant it.',
    };
  }
  return { forbidden, message: 'Something went wrong loading this data.' };
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { message } = errorMessage(error);
  return (
    <div
      role="alert"
      className="rounded-xl border border-danger/40 bg-danger/10 px-6 py-6 text-sm text-slate-200"
    >
      <p>{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
        >
          Retry
        </button>
      )}
    </div>
  );
}
