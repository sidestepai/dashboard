/**
 * Resolver from an API's `auth` reference to the guarding auth table's name.
 * Fetches the tables list (shared cache) once and returns a stable lookup used
 * by both the APIs browser and the API detail pane.
 */
import { useMemo } from 'react';
import { useTables } from './use-tables';
import { authTableId, type ApiAuth } from './types';

export function useAuthTableName(workspaceId: number | null): (auth?: ApiAuth) => string | null {
  const tables = useTables(workspaceId);
  return useMemo(() => {
    const names = new Map((tables.data?.items ?? []).map((t) => [t.id, t.name]));
    return (auth?: ApiAuth) => {
      const id = authTableId(auth);
      return id != null ? (names.get(id) ?? null) : null;
    };
  }, [tables.data]);
}
