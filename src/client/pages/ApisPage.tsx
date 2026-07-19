/**
 * APIs browser: the workspace's API groups, each listing its endpoints with the
 * HTTP verb and authentication state. Read-only — rows link to detail, nothing
 * mutates. Auth-table names are resolved by joining API `auth` references against
 * the tables list.
 */
import { Link } from 'react-router-dom';
import { useApiGroups } from '../lib/meta/use-api-groups';
import { useApis } from '../lib/meta/use-apis';
import { useTables } from '../lib/meta/use-tables';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import { authTableId, type Api, type ApiGroup } from '../lib/meta/types';
import { AuthBadge } from '../components/AuthBadge';
import { VerbChip } from '../components/VerbChip';
import { Pagination } from '../components/Pagination';
import { Loading } from '../components/Loading';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { useState } from 'react';

type TableNames = Map<number, string>;

function ApiRow({ api, groupId, tableNames }: { api: Api; groupId: number; tableNames: TableNames }) {
  const tableId = authTableId(api.auth);
  const tableName = tableId != null ? (tableNames.get(tableId) ?? null) : null;
  return (
    <li>
      <Link
        to={`/apis/${groupId}/${api.id}`}
        className="flex items-center gap-3 rounded-lg border border-slate-800 bg-midnight/40 px-4 py-2.5 transition hover:border-slate-700"
      >
        <VerbChip verb={api.verb} />
        <span className="font-mono text-sm text-slate-100">{api.name}</span>
        <span className="ml-auto">
          <AuthBadge auth={api.auth} tableName={tableName} />
        </span>
      </Link>
    </li>
  );
}

function ApiGroupSection({
  group,
  workspaceId,
  tableNames,
}: {
  group: ApiGroup;
  workspaceId: number;
  tableNames: TableNames;
}) {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useApis(workspaceId, group.id, page);

  return (
    <section className="mb-8">
      <h2 className="mb-3 font-mono text-sm font-semibold text-slate-300">{group.name}</h2>
      {isLoading && <Loading label="Loading endpoints…" />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.items.length === 0 && <EmptyState message="No endpoints in this group." />}
      {data && data.items.length > 0 && (
        <>
          <ul className="flex flex-col gap-2">
            {data.items.map((api) => (
              <ApiRow key={api.id} api={api} groupId={group.id} tableNames={tableNames} />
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
    </section>
  );
}

export function ApisPage() {
  const workspaceId = useWorkspaceId();
  const [page, setPage] = useState(1);
  const groups = useApiGroups(workspaceId, page);
  const tables = useTables(workspaceId);

  const tableNames: TableNames = new Map(
    (tables.data?.items ?? []).map((t) => [t.id, t.name]),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-xl font-semibold text-slate-100">APIs</h1>

      {groups.isLoading && <Loading label="Loading API groups…" />}
      {groups.isError && <ErrorState error={groups.error} onRetry={() => void groups.refetch()} />}
      {groups.data && groups.data.items.length === 0 && (
        <EmptyState message="No API groups in this workspace yet." />
      )}
      {groups.data && groups.data.items.length > 0 && (
        <>
          {groups.data.items.map((group) => (
            <ApiGroupSection
              key={group.id}
              group={group}
              workspaceId={workspaceId as number}
              tableNames={tableNames}
            />
          ))}
          <Pagination
            curPage={groups.data.curPage}
            hasPrev={groups.data.prevPage != null}
            hasNext={groups.data.nextPage != null}
            onPage={setPage}
          />
        </>
      )}
    </div>
  );
}
