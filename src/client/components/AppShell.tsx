/**
 * Authenticated layout: a header with the wordmark, the signed-in identity, and
 * a sign-out action, above a body that pairs the primary sidebar with the
 * routed page content.
 */
import type { ReactNode } from 'react';
import { useAuth } from '../lib/auth-context';
import { Wordmark } from './Wordmark';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-800 bg-midnight/60 px-6 py-3">
        <Wordmark className="text-lg" />
        <div className="flex items-center gap-4">
          {user && (
            <span className="font-mono text-xs text-slate-400">
              {user.email ?? user.name ?? String(user.sub)}
            </span>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-auto px-6 py-8">
          <div className="mx-auto max-w-4xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
