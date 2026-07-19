/** Explicit "nothing here" panel — used when a list or table has no items. */
export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-800 bg-midnight/20 px-6 py-10 text-center">
      <p className="font-mono text-sm text-slate-500">{message}</p>
    </div>
  );
}
