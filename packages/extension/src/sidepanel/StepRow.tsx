import type { RunStep } from '@nudge/shared';
import { formatTime } from './time';

/** One step of the run, with blocks that fill when it's done. */
export function StepRow({ step }: { step: RunStep }) {
  return (
    <div className={`step ${step.status}`}>
      <span className="blocks" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />
        ))}
      </span>
      <span>{step.label}</span>
      <span className="mono">{step.elapsedSec !== undefined ? formatTime(step.elapsedSec) : ''}</span>
    </div>
  );
}
