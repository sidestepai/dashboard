/**
 * Authenticated dashboard shell. Proves the auth + proxy loop by rendering the
 * signed-in identity (from the header, via /api/session) and the developer's
 * accessible instances fetched through the BFF proxy. Real feature panels come
 * later.
 */
import { useCallback, useEffect, useState } from 'react';
import { xanoGet, ReauthError } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { Loading } from '../components/Loading';
import { InstanceList, type Instance } from '../components/InstanceList';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; instances: Instance[] }
  | { kind: 'error' };

export function DashboardPage() {
  const { user, setUnauthenticated } = useAuth();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const instances = await xanoGet<Instance[]>('instance');
      setState({ kind: 'ready', instances });
    } catch (err) {
      if (err instanceof ReauthError) {
        setUnauthenticated();
        return;
      }
      setState({ kind: 'error' });
    }
  }, [setUnauthenticated]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-100">
          Welcome{user?.name ? `, ${user.name}` : ''}
        </h1>
        <p className="text-sm text-slate-400">Your Xano instances</p>
      </div>

      {state.kind === 'loading' && <Loading label="Loading instances…" />}

      {state.kind === 'error' && (
        <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-6 text-center">
          <p className="mb-3 text-sm text-danger">Couldn't load your instances.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-slate-500"
          >
            Retry
          </button>
        </div>
      )}

      {state.kind === 'ready' && <InstanceList instances={state.instances} />}
    </div>
  );
}
