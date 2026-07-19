/** Paginated read-only row browser for a table. (Implemented by U8.) */
import type { SchemaColumn } from '../lib/meta/types';

export function TableContent({
  workspaceId,
  tableId,
  schema,
}: {
  workspaceId: number | null;
  tableId: number;
  schema: SchemaColumn[];
}) {
  void workspaceId;
  void tableId;
  void schema;
  return null;
}
