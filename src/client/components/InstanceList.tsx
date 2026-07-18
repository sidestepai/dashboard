/**
 * Renders the developer's accessible Xano instances. Shape is intentionally
 * permissive — the master `instance` endpoint returns richer records than we
 * surface here; this first slice shows name/display, region, and status.
 */
export interface Instance {
  id: number;
  name?: string;
  display?: string;
  region?: string;
  status?: string;
  xdo?: { display?: string };
}

function instanceLabel(inst: Instance): string {
  return inst.display ?? inst.xdo?.display ?? inst.name ?? `instance ${inst.id}`;
}

export function InstanceList({ instances }: { instances: Instance[] }) {
  if (instances.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-800 px-4 py-8 text-center text-sm text-slate-500">
        No instances found for this account.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-800 overflow-hidden rounded-lg border border-slate-800">
      {instances.map((inst) => (
        <li
          key={inst.id}
          className="flex items-center justify-between bg-midnight/30 px-4 py-3 transition hover:bg-midnight/60"
        >
          <div className="flex flex-col">
            <span className="font-mono text-sm text-slate-100">{instanceLabel(inst)}</span>
            {inst.region && (
              <span className="text-xs text-slate-500">{inst.region}</span>
            )}
          </div>
          {inst.status && (
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
              {inst.status}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
