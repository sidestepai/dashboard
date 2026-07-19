/**
 * Tables browser: the workspace's database tables, flagging which are auth
 * (user) tables. Read-only — rows link to the table's schema/content detail.
 */
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useTables } from '../lib/meta/use-tables';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import { Pagination } from '../components/Pagination';
import { AuthTableBadge } from '../components/AuthBadge';
import { AsyncSection } from '../components/AsyncSection';

export function TablesPage() {
  const workspaceId = useWorkspaceId();
  const [page, setPage] = useState(1);
  const query = useTables(workspaceId, page);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-xl font-semibold text-slate-100">Tables</h1>
      <AsyncSection
        query={query}
        loadingLabel="Loading tables…"
        emptyMessage="No tables in this workspace yet."
        isEmpty={(data) => data.items.length === 0}
      >
        {(data) => (
          <>
            <ul className="flex flex-col gap-2">
              {data.items.map((table) => (
                <li key={table.id}>
                  <Link
                    to={`/tables/${table.id}`}
                    className="flex items-center gap-3 rounded-lg border border-slate-800 bg-midnight/40 px-4 py-2.5 transition hover:border-slate-700"
                  >
                    <span className="font-mono text-sm text-slate-100">{table.name}</span>
                    {table.auth && <AuthTableBadge />}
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
      </AsyncSection>
    </div>
  );
}
