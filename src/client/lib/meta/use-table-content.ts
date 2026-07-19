/** Read a page of a table's row content (live data source). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { ContentPage } from './types';

export function useTableContent(
  workspaceId: number | null,
  tableId: number | null,
  page = 1,
  perPage = 50,
) {
  return useQuery({
    queryKey: ['table-content', workspaceId, tableId, page, perPage],
    enabled: workspaceId != null && tableId != null,
    queryFn: () =>
      instanceGet<ContentPage>(
        metaPaths.tableContent(workspaceId as number, tableId as number, { page, perPage }),
      ),
  });
}
