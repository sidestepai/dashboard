/**
 * Authentication-state badge for an API. Public when the `auth` field is falsy;
 * otherwise Authenticated, naming the guarding auth table when it resolves.
 */
import { isAuthenticated, type ApiAuth } from '../lib/meta/types';

export function AuthBadge({ auth, tableName }: { auth?: ApiAuth; tableName?: string | null }) {
  if (!isAuthenticated(auth)) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-400">
        Public
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
      <span aria-hidden>🔒</span>
      {tableName ? `Auth · ${tableName}` : 'Authenticated'}
    </span>
  );
}
