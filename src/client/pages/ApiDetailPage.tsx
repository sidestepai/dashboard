/**
 * API detail: full read-only inspection of a single endpoint — verb, name,
 * description, authentication state, declared inputs, and cache settings.
 * Inspect-only: no mutation controls (sidestep code is the source of truth).
 */
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApiDetail } from '../lib/meta/use-api-detail';
import { useAuthTableName } from '../lib/meta/use-auth-table-names';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import type { Api, ApiInput } from '../lib/meta/types';
import { AuthBadge } from '../components/AuthBadge';
import { VerbChip } from '../components/VerbChip';
import { EmptyState } from '../components/EmptyState';
import { AsyncSection } from '../components/AsyncSection';

function Section({ title, children }: { title: string; children: ReactNode }) {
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
  const gId = groupId && Number.isFinite(Number(groupId)) ? Number(groupId) : null;
  const aId = apiId && Number.isFinite(Number(apiId)) ? Number(apiId) : null;
  const query = useApiDetail(workspaceId, gId, aId);
  const resolveAuthTable = useAuthTableName(workspaceId);

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/apis" className="mb-4 inline-block text-sm text-accent hover:underline">
        ← APIs
      </Link>
      <AsyncSection query={query} loadingLabel="Loading endpoint…" emptyMessage="Endpoint not found.">
        {(api) => <ApiDetail api={api} tableName={resolveAuthTable(api.auth)} />}
      </AsyncSection>
    </div>
  );
}
