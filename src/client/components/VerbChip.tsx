/** Small colored chip for an HTTP verb. */
import type { HttpVerb } from '../lib/meta/types';

const COLORS: Record<string, string> = {
  GET: 'bg-signal/15 text-signal',
  POST: 'bg-accent/15 text-accent',
  PUT: 'bg-amber-400/15 text-amber-300',
  PATCH: 'bg-amber-400/15 text-amber-300',
  DELETE: 'bg-danger/15 text-danger',
  HEAD: 'bg-slate-700/40 text-slate-300',
};

export function VerbChip({ verb }: { verb: HttpVerb | string }) {
  const color = COLORS[verb] ?? 'bg-slate-700/40 text-slate-300';
  return (
    <span
      className={`inline-flex w-16 justify-center rounded px-1.5 py-0.5 text-xs font-semibold ${color}`}
    >
      {verb}
    </span>
  );
}
