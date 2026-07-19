/**
 * Resolver from an API's `auth` reference to the guarding auth table's name.
 * Fetches the tables list (shared cache) once and returns a stable lookup used
 * by both the APIs browser and the API detail pane.
 */
import { useMemo } from 'react';
import { useTables } from './use-tables';
import { authTableId, type ApiAuth } from './types';

export function useAuthTableName(workspaceId: number | null): (auth?: ApiAuth) => string | null {
  // Pull a wide page so auth-table names still resolve in workspaces with many
  // tables (the default 50-row page would miss ids on later pages).
  const tables = useTables(workspaceId, 1, 200);
  return useMemo(() => {
    const names = new Map((tables.data?.items ?? []).map((t) => [t.id, t.name]));
    return (auth?: ApiAuth) => {
      const id = authTableId(auth);
      return id != null ? (names.get(id) ?? null) : null;
    };
  }, [tables.data]);
}
