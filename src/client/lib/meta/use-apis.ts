/** Read the APIs within a single API group (paginated). */
import { useQuery } from '@tanstack/react-query';
import { instanceGet } from '../api';
import { metaPaths } from './paths';
import type { Api, Paginated } from './types';

/** Query options for a group's APIs — shared so the Overview fan-out
 * (`useQueries`) and this hook can't drift on key shape or fetcher. */
export function apisQueryOptions(
  workspaceId: number | null,
  groupId: number,
  page = 1,
  perPage = 50,
) {
  return {
    queryKey: ['apis', workspaceId, groupId, page, perPage] as const,
    enabled: workspaceId != null,
    queryFn: () =>
      instanceGet<Paginated<Api>>(metaPaths.apis(workspaceId as number, groupId, { page, perPage })),
  };
}

export function useApis(workspaceId: number | null, groupId: number | null, page = 1, perPage = 50) {
  return useQuery({
    ...apisQueryOptions(workspaceId, groupId as number, page, perPage),
    enabled: workspaceId != null && groupId != null,
  });
}
