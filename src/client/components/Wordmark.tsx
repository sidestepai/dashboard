/**
 * Text wordmark for the dashboard. Intentionally a simple logotype, not the
 * distinct mesh0 brand mark (see plan Open Questions on final brand values).
 */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-mono font-semibold tracking-tight ${className}`}>
      <span className="text-slate-100">xano</span>
      <span className="text-accent">ts</span>
    </span>
  );
}
