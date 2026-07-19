/** Read the workspace's API groups (paginated). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { ApiGroup, Paginated } from './types';

export function useApiGroups(workspaceId: number | null, page = 1, perPage = 50) {
  return useQuery({
    queryKey: ['api-groups', workspaceId, page, perPage],
    enabled: workspaceId != null,
    queryFn: () =>
      instanceGet<Paginated<ApiGroup>>(metaPaths.apiGroups(workspaceId as number, { page, perPage })),
  });
}
