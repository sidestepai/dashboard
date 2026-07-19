/** Read the workspace's database tables (paginated). Shared by the Tables
 * browser and the APIs browser (to resolve auth-table names). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { Paginated, Table } from './types';

export function useTables(workspaceId: number | null, page = 1, perPage = 50) {
  return useQuery({
    queryKey: ['tables', workspaceId, page, perPage],
    enabled: workspaceId != null,
    queryFn: () =>
      instanceGet<Paginated<Table>>(metaPaths.tables(workspaceId as number, { page, perPage })),
  });
}
