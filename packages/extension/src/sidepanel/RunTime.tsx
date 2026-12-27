import type { RunRecord } from '@nudge/shared';
import { formatTime } from './time';
import { useRunSeconds } from './use-run-seconds';

/** How long a run has taken, ticking while the agent works. */
export function RunTime({ run }: { run?: RunRecord }) {
  return <span className="time">{formatTime(useRunSeconds(run))}</span>;
}
