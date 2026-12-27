import { isActiveStatus, isWaitingStatus, type RequestRecord } from '@nudge/shared';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { runCost } from '@/lib/cost';
import { inOrder } from '@/lib/runs';
import { useRunSeconds } from '@/lib/use-run-seconds';
import { cn } from '@/lib/utils';
import { formatDuration } from '../api';
import { StepMeter } from './StepMeter';

/** The latest run: how long it took, what it cost, and each step on a shared time line. */
export function RunPanel({ request }: { request: RequestRecord }) {
  const run = request.runs[request.runs.length - 1];
  const seconds = useRunSeconds(run);
  const steps = inOrder(run?.steps ?? []);
  const active = !run?.startedAt || isActiveStatus(run.status) || isWaitingStatus(run.status);
  const usage = run?.tokensIn
    ? runCost(run)
    : active
      ? 'no cost yet'
      : 'no cost recorded';
  return (
    <Card>
      <CardHeader>
        <CardTitle>{request.runs.length > 1 ? `Run ${request.runs.length}` : 'Run'}</CardTitle>
        <span>{run?.provider ?? 'simulated'}</span>
      </CardHeader>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft px-[18px] py-5">
        <span className="font-display text-[76px] font-black leading-none text-violet-text">
          {formatDuration(seconds)}
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-[17px]">{run?.status === 'pr_open' || run?.status === 'merged' ? 'to pull request' : active ? 'so far' : 'until it stopped'}</span>
          <span className="font-mono text-xs text-muted-foreground">{usage}</span>
        </span>
      </div>
      {steps.length === 0 ? (
        <p className="px-[18px] py-4 text-sm text-muted-foreground">{run?.status === 'awaiting_approval' ? 'Starts once it’s approved.' : 'Waiting for the agent to start.'}</p>
      ) : (
        <ol>
          {steps.map((step, i) => (
            <li key={step.key} className="flex flex-col gap-1.5 border-b border-line-row px-[18px] py-2.5 last:border-b-0">
              <span className="flex justify-between gap-3 text-[13px]">
                <span className={cn(step.status === 'waiting' && 'text-faint')}>{step.label}</span>
                <span className="flex-none font-mono text-xs text-muted-foreground">
                  {step.elapsedSec !== undefined ? formatDuration(step.elapsedSec) : ''}
                </span>
              </span>
              <StepMeter step={step} startSec={steps[i - 1]?.elapsedSec ?? 0} totalSec={seconds} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
