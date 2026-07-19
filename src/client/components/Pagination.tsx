/**
 * Page navigation driven by the meta API's list wrapper (`curPage` /
 * `nextPage` / `prevPage`). Renders nothing when there is only one page.
 */
export function Pagination({
  curPage,
  hasPrev,
  hasNext,
  onPage,
  total,
}: {
  curPage: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPage: (page: number) => void;
  total?: number;
}) {
  if (!hasPrev && !hasNext) return null;
  return (
    <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
      <button
        type="button"
        disabled={!hasPrev}
        onClick={() => onPage(curPage - 1)}
        className="rounded-md border border-slate-700 px-2.5 py-1 font-medium transition enabled:hover:border-slate-500 enabled:hover:text-slate-100 disabled:opacity-40"
      >
        Previous
      </button>
      <span className="font-mono">Page {curPage}</span>
      <button
        type="button"
        disabled={!hasNext}
        onClick={() => onPage(curPage + 1)}
        className="rounded-md border border-slate-700 px-2.5 py-1 font-medium transition enabled:hover:border-slate-500 enabled:hover:text-slate-100 disabled:opacity-40"
      >
        Next
      </button>
      {total != null && <span className="ml-auto font-mono">{total} total</span>}
    </div>
  );
}
