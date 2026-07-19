/** Read the APIs within a single API group (paginated). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { Api, Paginated } from './types';

export function useApis(workspaceId: number | null, groupId: number | null, page = 1, perPage = 50) {
  return useQuery({
    queryKey: ['apis', workspaceId, groupId, page, perPage],
    enabled: workspaceId != null && groupId != null,
    queryFn: () =>
      instanceGet<Paginated<Api>>(
        metaPaths.apis(workspaceId as number, groupId as number, { page, perPage }),
      ),
  });
}
