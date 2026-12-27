import type { RunRecord } from '@nudge/shared';
import { useRunSeconds } from '@/lib/use-run-seconds';
import { formatDuration } from '../api';

/** How long a run has taken, ticking while the agent works. */
export function RunTime({ run }: { run?: RunRecord }) {
  const seconds = useRunSeconds(run);
  return <>{run?.startedAt ? formatDuration(seconds) : '–'}</>;
}
