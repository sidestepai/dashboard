/**
 * API detail: full read-only inspection of a single endpoint — verb, name,
 * description, authentication state, declared inputs, and cache settings.
 * Inspect-only: no mutation controls (sidestep code is the source of truth).
 */
import { Link, useParams } from 'react-router-dom';
import { useApiDetail } from '../lib/meta/use-api-detail';
import { useTables } from '../lib/meta/use-tables';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import { authTableId, type Api, type ApiInput } from '../lib/meta/types';
import { AuthBadge } from '../components/AuthBadge';
import { VerbChip } from '../components/VerbChip';
import { Loading } from '../components/Loading';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="mb-2 text-xs uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </div>
  );
}

function InputsTable({ inputs }: { inputs: ApiInput[] }) {
  if (inputs.length === 0) return <EmptyState message="No declared inputs." />;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-midnight/40 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">Type</th>
            <th className="px-4 py-2 font-medium">Required</th>
          </tr>
        </thead>
        <tbody className="font-mono text-slate-200">
          {inputs.map((input) => (
            <tr key={input.name} className="border-t border-slate-800">
              <td className="px-4 py-2">{input.name}</td>
              <td className="px-4 py-2 text-slate-400">{input.type ?? '—'}</td>
              <td className="px-4 py-2 text-slate-400">{input.required ? 'yes' : 'no'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ApiDetail({ api, tableName }: { api: Api; tableName: string | null }) {
  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        <VerbChip verb={api.verb} />
        <h1 className="text-xl font-semibold text-slate-100">{api.name}</h1>
        <span className="ml-auto">
          <AuthBadge auth={api.auth} tableName={tableName} />
        </span>
      </div>

      {api.description && (
        <Section title="Description">
          <p className="text-sm text-slate-300">{api.description}</p>
        </Section>
      )}

      <Section title="Inputs">
        <InputsTable inputs={api.input ?? []} />
      </Section>

      <Section title="Cache">
        <p className="font-mono text-sm text-slate-300">
          {api.cache?.active
            ? `enabled${api.cache.ttl != null ? ` · ttl ${api.cache.ttl}s` : ''}`
            : 'disabled'}
        </p>
      </Section>
    </>
  );
}

export function ApiDetailPage() {
  const { groupId, apiId } = useParams();
  const workspaceId = useWorkspaceId();
  const gId = groupId ? Number(groupId) : null;
  const aId = apiId ? Number(apiId) : null;
  const { data, isLoading, isError, error, refetch } = useApiDetail(workspaceId, gId, aId);
  const tables = useTables(workspaceId);

  const tableId = data ? authTableId(data.auth) : null;
  const tableName =
    tableId != null ? (tables.data?.items.find((t) => t.id === tableId)?.name ?? null) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/apis" className="mb-4 inline-block text-sm text-accent hover:underline">
        ← APIs
      </Link>
      {isLoading && <Loading label="Loading endpoint…" />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && !isLoading && !isError && <ApiDetail api={data} tableName={tableName} />}
      {!data && !isLoading && !isError && <EmptyState message="Endpoint not found." />}
    </div>
  );
}
