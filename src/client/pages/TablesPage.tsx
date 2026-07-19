/**
 * Tables browser: the workspace's database tables, flagging which are auth
 * (user) tables. Read-only — rows link to the table's schema/content detail.
 */
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useTables } from '../lib/meta/use-tables';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import { Pagination } from '../components/Pagination';
import { Loading } from '../components/Loading';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';

export function TablesPage() {
  const workspaceId = useWorkspaceId();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useTables(workspaceId, page);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-xl font-semibold text-slate-100">Tables</h1>

      {isLoading && <Loading label="Loading tables…" />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState message="No tables in this workspace yet." />
      )}
      {data && data.items.length > 0 && (
        <>
          <ul className="flex flex-col gap-2">
            {data.items.map((table) => (
              <li key={table.id}>
                <Link
                  to={`/tables/${table.id}`}
                  className="flex items-center gap-3 rounded-lg border border-slate-800 bg-midnight/40 px-4 py-2.5 transition hover:border-slate-700"
                >
                  <span className="font-mono text-sm text-slate-100">{table.name}</span>
                  {table.auth && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                      <span aria-hidden>🔐</span>
                      Auth table
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            curPage={data.curPage}
            hasPrev={data.prevPage != null}
            hasNext={data.nextPage != null}
            onPage={setPage}
          />
        </>
      )}
    </div>
  );
}
