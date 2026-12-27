import type { RunStep } from '@nudge/shared';
import { cn } from '@/lib/utils';

const BLOCKS = 30;

/** Where one step falls in the whole run: lit while it ran, dim before it, dark after. */
export function StepMeter({ step, startSec, totalSec }: { step: RunStep; startSec: number; totalSec: number }) {
  const at = (sec: number) => (totalSec > 0 ? (sec / totalSec) * BLOCKS : 0);
  const from = Math.min(BLOCKS - 1, Math.floor(at(startSec)));
  const waiting = step.status === 'waiting';
  const to = waiting ? 0 : Math.max(from + 1, Math.round(at(step.status === 'active' ? totalSec : (step.elapsedSec ?? startSec))));
  const lit = step.status === 'failed' ? 'bg-destructive' : step.status === 'active' ? 'animate-blink bg-marker' : 'bg-violet-text';
  return (
    <span className="flex gap-0.5" aria-hidden="true">
      {Array.from({ length: BLOCKS }, (_, i) => (
        <span key={i} className={cn('h-1.5 flex-1', i < from && !waiting ? 'bg-line-soft' : i < to ? lit : 'bg-secondary')} />
      ))}
    </span>
  );
}
