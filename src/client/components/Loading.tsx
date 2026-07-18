export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex items-center gap-3 text-slate-500">
        <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
        <span className="font-mono text-sm">{label}</span>
      </div>
    </div>
  );
}
