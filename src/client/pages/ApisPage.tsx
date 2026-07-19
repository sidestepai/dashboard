/**
 * APIs browser: the workspace's API groups, each listing its endpoints with the
 * HTTP verb and authentication state. Read-only — rows link to detail, nothing
 * mutates. Auth-table names are resolved by joining API `auth` references against
 * the tables list.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApiGroups } from '../lib/meta/use-api-groups';
import { useApis } from '../lib/meta/use-apis';
import { useAuthTableName } from '../lib/meta/use-auth-table-names';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import type { Api, ApiGroup, ApiAuth } from '../lib/meta/types';
import { AuthBadge } from '../components/AuthBadge';
import { VerbChip } from '../components/VerbChip';
import { Pagination } from '../components/Pagination';
import { AsyncSection } from '../components/AsyncSection';

type ResolveAuthTable = (auth?: ApiAuth) => string | null;

function ApiRow({
  api,
  groupId,
  resolveAuthTable,
}: {
  api: Api;
  groupId: number;
  resolveAuthTable: ResolveAuthTable;
}) {
  return (
    <li>
      <Link
        to={`/apis/${groupId}/${api.id}`}
        className="flex items-center gap-3 rounded-lg border border-slate-800 bg-midnight/40 px-4 py-2.5 transition hover:border-slate-700"
      >
        <VerbChip verb={api.verb} />
        <span className="font-mono text-sm text-slate-100">{api.name}</span>
        <span className="ml-auto">
          <AuthBadge auth={api.auth} tableName={resolveAuthTable(api.auth)} />
        </span>
      </Link>
    </li>
  );
}

function ApiGroupSection({
  group,
  workspaceId,
  resolveAuthTable,
}: {
  group: ApiGroup;
  workspaceId: number;
  resolveAuthTable: ResolveAuthTable;
}) {
  const [page, setPage] = useState(1);
  const query = useApis(workspaceId, group.id, page);

  return (
    <section className="mb-8">
      <h2 className="mb-3 font-mono text-sm font-semibold text-slate-300">{group.name}</h2>
      <AsyncSection
        query={query}
        loadingLabel="Loading endpoints…"
        emptyMessage="No endpoints in this group."
        isEmpty={(data) => data.items.length === 0}
      >
        {(data) => (
          <>
            <ul className="flex flex-col gap-2">
              {data.items.map((api) => (
                <ApiRow
                  key={api.id}
                  api={api}
                  groupId={group.id}
                  resolveAuthTable={resolveAuthTable}
                />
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
    </section>
  );
}

export function ApisPage() {
  const workspaceId = useWorkspaceId();
  const [page, setPage] = useState(1);
  const groups = useApiGroups(workspaceId, page);
  const resolveAuthTable = useAuthTableName(workspaceId);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-xl font-semibold text-slate-100">APIs</h1>
      <AsyncSection
        query={groups}
        loadingLabel="Loading API groups…"
        emptyMessage="No API groups in this workspace yet."
        isEmpty={(data) => data.items.length === 0}
      >
        {(data) => (
          <>
            {data.items.map((group) => (
              <ApiGroupSection
                key={group.id}
                group={group}
                workspaceId={workspaceId as number}
                resolveAuthTable={resolveAuthTable}
              />
            ))}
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
