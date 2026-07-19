/** Small pill/badge primitive. All status chips (auth state, flags) build on it. */
import type { ReactNode } from 'react';

type Tone = 'accent' | 'muted';

const TONES: Record<Tone, string> = {
  accent: 'bg-accent/15 text-accent',
  muted: 'bg-slate-800 text-slate-400',
};

export function Chip({
  tone,
  icon,
  children,
}: {
  tone: Tone;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {icon && <span aria-hidden>{icon}</span>}
      {children}
    </span>
  );
}
