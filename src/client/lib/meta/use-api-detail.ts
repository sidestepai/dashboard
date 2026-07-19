/** Read a single API endpoint's full detail. */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { Api } from './types';

export function useApiDetail(
  workspaceId: number | null,
  groupId: number | null,
  apiId: number | null,
) {
  return useQuery({
    queryKey: ['api-detail', workspaceId, groupId, apiId],
    enabled: workspaceId != null && groupId != null && apiId != null,
    queryFn: () =>
      instanceGet<Api>(
        metaPaths.apiDetail(workspaceId as number, groupId as number, apiId as number),
      ),
  });
}
