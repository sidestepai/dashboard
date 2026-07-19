/**
 * Table detail: a Schema tab (columns + indexes) and a Content tab (paginated
 * rows, wired by U8). Read-only throughout — sidestep code owns the structure.
 */
import { Link, useParams } from 'react-router-dom';
import { useState } from 'react';
import { useTableDetail } from '../lib/meta/use-table-detail';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import type { SchemaColumn, TableDetail, TableIndex } from '../lib/meta/types';
import { Loading } from '../components/Loading';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { TableContent } from '../components/TableContent';

type Tab = 'schema' | 'content';

function cellDefault(value: unknown): string {
  if (value == null || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function SchemaTable({ columns }: { columns: SchemaColumn[] }) {
  if (columns.length === 0) return <EmptyState message="This table has no columns." />;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-midnight/40 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">Type</th>
            <th className="px-4 py-2 font-medium">Nullable</th>
            <th className="px-4 py-2 font-medium">Required</th>
            <th className="px-4 py-2 font-medium">Default</th>
          </tr>
        </thead>
        <tbody className="font-mono text-slate-200">
          {columns.map((col) => (
            <tr key={col.name} className="border-t border-slate-800 align-top">
              <td className="px-4 py-2">{col.name}</td>
              <td className="px-4 py-2 text-slate-400">
                {col.type}
                {col.list ? '[]' : ''}
                {col.values && col.values.length > 0 && (
                  <span className="block text-xs text-slate-500">{col.values.join(', ')}</span>
                )}
              </td>
              <td className="px-4 py-2 text-slate-400">{col.nullable ? 'yes' : 'no'}</td>
              <td className="px-4 py-2 text-slate-400">{col.required ? 'yes' : 'no'}</td>
              <td className="px-4 py-2 text-slate-400">{cellDefault(col.default)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IndexList({ indexes }: { indexes: TableIndex[] }) {
  if (indexes.length === 0) return <EmptyState message="No indexes." />;
  return (
    <ul className="flex flex-col gap-2">
      {indexes.map((idx, i) => (
        <li
          key={idx.name ?? i}
          className="rounded-lg border border-slate-800 bg-midnight/40 px-4 py-2 font-mono text-sm text-slate-200"
        >
          <span className="text-slate-400">{idx.type ?? 'index'}</span>{' '}
          {(idx.fields ?? []).map((f) => f.name).join(', ') || idx.name}
        </li>
      ))}
    </ul>
  );
}

function SchemaTab({ table }: { table: TableDetail }) {
  return (
    <>
      <section className="mb-8">
        <h2 className="mb-3 text-xs uppercase tracking-wide text-slate-500">Columns</h2>
        <SchemaTable columns={table.schema ?? []} />
      </section>
      <section>
        <h2 className="mb-3 text-xs uppercase tracking-wide text-slate-500">Indexes</h2>
        <IndexList indexes={table.index ?? []} />
      </section>
    </>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'border-b-2 px-1 pb-2 text-sm font-medium transition',
        active
          ? 'border-accent text-slate-100'
          : 'border-transparent text-slate-400 hover:text-slate-200',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

export function TableDetailPage() {
  const { tableId } = useParams();
  const workspaceId = useWorkspaceId();
  const tId = tableId ? Number(tableId) : null;
  const [tab, setTab] = useState<Tab>('schema');
  const { data, isLoading, isError, error, refetch } = useTableDetail(workspaceId, tId);

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/tables" className="mb-4 inline-block text-sm text-accent hover:underline">
        ← Tables
      </Link>

      {isLoading && <Loading label="Loading table…" />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {!data && !isLoading && !isError && <EmptyState message="Table not found." />}

      {data && (
        <>
          <div className="mb-6 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-100">{data.name}</h1>
            {data.auth && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                <span aria-hidden>🔐</span>
                Auth table
              </span>
            )}
          </div>

          <div className="mb-6 flex gap-6 border-b border-slate-800">
            <TabButton active={tab === 'schema'} onClick={() => setTab('schema')}>
              Schema
            </TabButton>
            <TabButton active={tab === 'content'} onClick={() => setTab('content')}>
              Content
            </TabButton>
          </div>

          {tab === 'schema' && <SchemaTab table={data} />}
          {tab === 'content' && tId != null && (
            <TableContent workspaceId={workspaceId} tableId={tId} schema={data.schema ?? []} />
          )}
        </>
      )}
    </div>
  );
}
