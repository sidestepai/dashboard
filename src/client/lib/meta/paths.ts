/**
 * Workspace-scoped path builders for the meta API, relative to the BFF proxy
 * mount (`/api/instance/` is prefixed by `instanceGet`/`instancePost`). Every
 * endpoint hangs off `workspace/{workspaceId}/…`.
 */

export interface PageParams {
  page?: number;
  perPage?: number;
}

/** Build a `?k=v` query string from defined params (empty string when none). */
export function queryString(params: Record<string, string | number | undefined>): string {
  const pairs = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  if (pairs.length === 0) return '';
  const usp = new URLSearchParams();
  for (const [k, v] of pairs) usp.set(k, String(v));
  return `?${usp.toString()}`;
}

function page({ page, perPage }: PageParams = {}): string {
  return queryString({ page, per_page: perPage });
}

export const metaPaths = {
  apiGroups: (workspaceId: number, p?: PageParams): string =>
    `workspace/${workspaceId}/apigroup${page(p)}`,

  apis: (workspaceId: number, groupId: number, p?: PageParams): string =>
    `workspace/${workspaceId}/apigroup/${groupId}/api${page(p)}`,

  apiDetail: (workspaceId: number, groupId: number, apiId: number): string =>
    `workspace/${workspaceId}/apigroup/${groupId}/api/${apiId}`,

  tables: (workspaceId: number, p?: PageParams): string =>
    `workspace/${workspaceId}/table${page(p)}`,

  tableDetail: (workspaceId: number, tableId: number): string =>
    `workspace/${workspaceId}/table/${tableId}`,

  tableSchema: (workspaceId: number, tableId: number): string =>
    `workspace/${workspaceId}/table/${tableId}/schema`,

  tableContent: (workspaceId: number, tableId: number, p?: PageParams): string =>
    `workspace/${workspaceId}/table/${tableId}/content${page(p)}`,
};
