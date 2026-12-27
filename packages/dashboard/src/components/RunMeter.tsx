import type { RunRecord, RunStep } from '@nudge/shared';
import { inOrder } from '@/lib/runs';
import { cn } from '@/lib/utils';

/** How many blocks to show before a run has its steps. */
const USUAL_STEPS = 7;

const STEP_CLASS: Record<RunStep['status'], string> = {
  done: 'border-primary bg-primary',
  active: 'animate-blink border-marker bg-marker',
  failed: 'border-destructive bg-destructive',
  waiting: 'border-input',
};

/** One block per step of a run. */
export function RunMeter({ run, className }: { run?: RunRecord; className?: string }) {
  const steps = inOrder(run?.steps ?? []);
  const done = steps.filter((s) => s.status === 'done').length;
  const total = steps.length || USUAL_STEPS;
  return (
    <span role="img" aria-label={`${done} of ${total} steps done`} className={cn('flex gap-[3px]', className)}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn('h-3 max-w-[22px] flex-1 border', STEP_CLASS[steps[i]?.status ?? 'waiting'])}
        />
      ))}
    </span>
  );
}
