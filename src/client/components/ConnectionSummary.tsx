/**
 * Read-only summary of the connected instance/workspace and signed-in identity,
 * sourced entirely from the session claims (no extra API call).
 */
import { useAuth } from '../lib/auth-context';

/** Pretty instance host from its API origin (e.g. inst.xano.io). */
function hostOf(origin: string | null): string {
  if (!origin) return 'unknown';
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-slate-500">{label}</span>
      <span className="font-mono text-sm text-slate-100 break-all">{value}</span>
    </div>
  );
}

export function ConnectionSummary() {
  const { user, connection } = useAuth();
  return (
    <>
      <div className="grid gap-5 rounded-xl border border-slate-800 bg-midnight/40 p-6 sm:grid-cols-2">
        <Field label="Instance" value={hostOf(connection?.instanceOrigin ?? null)} />
        <Field
          label="Instance ID"
          value={connection?.instanceId != null ? String(connection.instanceId) : '—'}
        />
        <Field
          label="Workspace"
          value={connection?.workspaceId != null ? String(connection.workspaceId) : '—'}
        />
        <Field label="Role" value={connection?.role ?? '—'} />
        <Field label="Signed in as" value={user?.email ?? user?.name ?? '—'} />
        <Field label="Workspace GUID" value={connection?.workspaceGuid ?? '—'} />
      </div>

      {!connection?.instanceOrigin && (
        <p className="mt-4 text-sm text-slate-500">
          Couldn't read the connected instance from your session. Try signing out and back in.
        </p>
      )}
    </>
  );
}
