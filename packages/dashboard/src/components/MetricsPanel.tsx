import type { DashboardMetrics, RepoRecord } from '@nudge/shared';
import { formatDuration } from '../api';
import { Meter } from './Meter';
import { Skeleton } from './Skeleton';

/** How well Nudge is doing, for one repo or all of them. */
export function MetricsPanel({ repo, metrics }: { repo?: RepoRecord; /** Null while loading. */ metrics: DashboardMetrics | null }) {
  // Every repo has its own time limit, so there's nothing to measure against for all of them.
  const limitMin = repo?.rules.limits.maxMinutes;
  const medianSec = metrics?.medianRunSec ?? 0;
  return (
    <section aria-label="Results" aria-busy={!metrics} className="panel flex flex-col">
      <div className="flex justify-between gap-3 border-b border-line-soft px-[18px] py-3 font-mono text-[13px] text-muted-foreground">
        <span className="truncate">{repo?.id ?? 'all repos'}</span>
        <span className="flex-none">all requests</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line-soft px-[18px] py-6">
        <span className="font-display text-[96px] font-black leading-none text-violet-text max-md:text-[72px]">
          {metrics ? `${metrics.mergedWithoutEditsPct}%` : <Skeleton className="h-[.72em] w-[2.4em]" />}
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-xl">of merges</span>
          <span className="font-mono text-[13px] text-muted-foreground">without edits from a reviewer</span>
        </span>
      </div>
      <div className="flex flex-col gap-2.5 border-b border-line-soft px-[18px] py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] text-violet-text">Median run</span>
          <span className="font-display text-[30px] font-black leading-none text-violet-text">
            {metrics ? formatDuration(medianSec) : <Skeleton className="h-[.8em] w-[2.4em]" />}
          </span>
        </div>
        {limitMin && (
          <Meter
            value={medianSec / (limitMin * 60)}
            label={`${formatDuration(medianSec)} of the ${limitMin} minute limit`}
          />
        )}
        <span className="font-mono text-xs text-muted-foreground">
          note sent to pull request{limitMin && `, of a ${limitMin} minute limit`}
        </span>
      </div>
      <div className="grid grid-cols-2">
        <div className="flex flex-col gap-1.5 border-r border-line-soft p-[18px]">
          <span className="font-display text-[40px] font-black leading-none">{metrics ? metrics.openRequests : <Skeleton className="h-[.8em] w-[.7em]" />}</span>
          <span className="text-sm">Open requests</span>
          <span className="font-mono text-xs text-muted-foreground">queued, running or in review</span>
        </div>
        <div className="flex flex-col gap-1.5 p-[18px]">
          <span className="font-display text-[40px] font-black leading-none">{metrics ? metrics.sentToHuman : <Skeleton className="h-[.8em] w-[.7em]" />}</span>
          <span className="text-sm">Sent to a person</span>
          <span className="font-mono text-xs text-muted-foreground">too big for a nudge</span>
        </div>
      </div>
    </section>
  );
}
