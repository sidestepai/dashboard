/**
 * Text wordmark for the dashboard. Intentionally a simple logotype.
 */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-mono font-semibold tracking-tight ${className}`}>
      <span className="text-slate-100">Side</span>
      <span className="text-accent">Step</span>
    </span>
  );
}
