/**
 * Overview: an at-a-glance summary of the connected workspace — counts of API
 * groups, endpoints (authenticated vs public), tables, and auth tables — above
 * the connection identity. Each section degrades independently so one failed
 * read doesn't blank the page.
 */
import { useQueries } from '@tanstack/react-query';
import { instanceGet } from '../lib/api';
import { metaPaths } from '../lib/meta/paths';
import { isAuthenticated, type Api, type Paginated } from '../lib/meta/types';
import { useApiGroups } from '../lib/meta/use-api-groups';
import { useTables } from '../lib/meta/use-tables';
import { useWorkspaceId } from '../lib/meta/use-workspace';
import { useAuth } from '../lib/auth-context';
import { ConnectionSummary } from '../components/ConnectionSummary';

const WIDE = 200;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-midnight/40 p-5">
      <span className="text-3xl font-semibold text-slate-100">{value}</span>
      <span className="text-xs uppercase tracking-wide text-slate-500">{label}</span>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

export function OverviewPage() {
  const { user } = useAuth();
  const workspaceId = useWorkspaceId();
  const groups = useApiGroups(workspaceId, 1, WIDE);
  const tables = useTables(workspaceId, 1, WIDE);

  const groupItems = groups.data?.items ?? [];
  const apiQueries = useQueries({
    queries: groupItems.map((g) => ({
      queryKey: ['apis', workspaceId, g.id, 1, WIDE],
      enabled: workspaceId != null,
      queryFn: () =>
        instanceGet<Paginated<Api>>(metaPaths.apis(workspaceId as number, g.id, { page: 1, perPage: WIDE })),
    })),
  });

  const allApis = apiQueries.flatMap((q) => q.data?.items ?? []);
  const apisLoading = groups.isLoading || apiQueries.some((q) => q.isLoading);
  const authedApis = allApis.filter((a) => isAuthenticated(a.auth)).length;

  const tableItems = tables.data?.items ?? [];
  const authTables = tableItems.filter((t) => t.auth).length;

  const num = (n: number, loading: boolean, error: boolean): string =>
    error ? '—' : loading ? '…' : String(n);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-100">
          Overview{user?.name ? `, ${user.name}` : ''}
        </h1>
        <p className="text-sm text-slate-400">What's in your connected workspace.</p>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="API groups"
          value={num(groupItems.length, groups.isLoading, groups.isError)}
        />
        <Stat label="APIs" value={num(allApis.length, apisLoading, groups.isError)} />
        <Stat
          label="Authenticated"
          value={num(authedApis, apisLoading, groups.isError)}
          hint={!apisLoading && !groups.isError ? `${allApis.length - authedApis} public` : undefined}
        />
        <Stat
          label="Tables"
          value={num(tableItems.length, tables.isLoading, tables.isError)}
          hint={!tables.isLoading && !tables.isError ? `${authTables} auth` : undefined}
        />
      </div>

      <h2 className="mb-3 text-xs uppercase tracking-wide text-slate-500">Connection</h2>
      <ConnectionSummary />
    </div>
  );
}
