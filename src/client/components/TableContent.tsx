/**
 * Paginated read-only row browser for a table. Columns follow the table schema
 * for stable ordering, falling back to the union of row keys. Read-only: this
 * is where row-cell editing would attach in a future slice, but nothing here
 * mutates today.
 */
import { useState } from 'react';
import type { SchemaColumn, TableRow } from '../lib/meta/types';
import { useTableContent } from '../lib/meta/use-table-content';
import { DataTable } from './DataTable';
import { Pagination } from './Pagination';
import { AsyncSection } from './AsyncSection';

/** Column order: schema columns first (with `id` ensured), else union of keys. */
export function deriveColumns(schema: SchemaColumn[], rows: TableRow[]): string[] {
  const names = schema.map((c) => c.name);
  if (names.length > 0) {
    const hasId = rows.some((r) => 'id' in r);
    return hasId && !names.includes('id') ? ['id', ...names] : names;
  }
  const seen = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) seen.add(key);
  return [...seen];
}

export function TableContent({
  workspaceId,
  tableId,
  schema,
}: {
  workspaceId: number | null;
  tableId: number;
  schema: SchemaColumn[];
}) {
  const [page, setPage] = useState(1);
  const query = useTableContent(workspaceId, tableId, page);

  return (
    <AsyncSection
      query={query}
      loadingLabel="Loading rows…"
      emptyMessage="This table has no rows."
      isEmpty={(data) => data.items.length === 0}
    >
      {(data) => (
        <>
          <DataTable columns={deriveColumns(schema, data.items)} rows={data.items} />
          <Pagination
            curPage={data.curPage}
            hasPrev={data.prevPage != null}
            hasNext={data.nextPage != null}
            onPage={setPage}
            total={data.itemsTotal}
          />
        </>
      )}
    </AsyncSection>
  );
}
