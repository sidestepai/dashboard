/** Read a single table's full detail (schema, indexes, auth flag, guid). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { TableDetail } from './types';

export function useTableDetail(workspaceId: number | null, tableId: number | null) {
  return useQuery({
    queryKey: ['table-detail', workspaceId, tableId],
    enabled: workspaceId != null && tableId != null,
    queryFn: () =>
      instanceGet<TableDetail>(metaPaths.tableDetail(workspaceId as number, tableId as number)),
  });
}
