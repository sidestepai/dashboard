/**
 * Generic read-only data grid: fixed columns, stringified cells. Objects and
 * arrays are JSON-stringified; null renders as a distinct marker so it's not
 * confused with an empty string. Nothing here is editable.
 */
import type { TableRow } from '../lib/meta/types';

export function formatCell(value: unknown): string {
  if (value === null) return '∅ null';
  if (value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function DataTable({ columns, rows }: { columns: string[]; rows: TableRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-midnight/40 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {columns.map((col) => (
              <th key={col} className="whitespace-nowrap px-4 py-2 font-medium">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono text-xs text-slate-200">
          {rows.map((row, i) => (
            <tr key={(row.id as string | number | undefined) ?? i} className="border-t border-slate-800">
              {columns.map((col) => {
                const raw = row[col];
                const text = formatCell(raw);
                return (
                  <td
                    key={col}
                    className={`max-w-xs truncate px-4 py-2 ${raw === null ? 'text-slate-600' : ''}`}
                    title={text}
                  >
                    {text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
