import { Link } from 'react-router-dom';
import type { DashboardMetrics, RepoRecord, RequestRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { DiffBlock } from './DiffBlock';
import { MetricsPanel } from './MetricsPanel';

/** The newest change waiting for a reviewer, or the newest change at all. */
function changeToShow(requests: RequestRecord[]) {
  const withDiff = requests.filter((r) => r.runs[r.runs.length - 1]?.diffFiles.length);
  return withDiff.find((r) => r.status === 'pr_open') ?? withDiff[0];
}

export function RequestsHero({
  repo,
  hasRepos,
  metrics,
  requests,
}: {
  /** Left out when requests from every repo are shown. */
  repo?: RepoRecord;
  hasRepos: boolean;
  metrics: DashboardMetrics | null;
  requests: RequestRecord[];
}) {
  const shown = changeToShow(requests);
  const file = shown?.runs[shown.runs.length - 1].diffFiles[0];
  return (
    <section className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <h1 className="font-display text-[64px] font-black leading-[1.02] tracking-[-.01em] max-md:text-[40px]">
          Small UI fixes, <span className="block text-violet-text">off the backlog.</span>
        </h1>
        <p className="max-w-[520px] text-lg leading-relaxed text-muted-foreground max-md:text-base">
          People point at the problem on staging. An agent fixes it the way your repo is written and opens a pull
          request for review.
        </p>
        {file && (
          <figure className="max-w-[520px] border border-border" aria-label={`From request ${shown.number}`}>
            <DiffBlock files={[{ ...file, lines: file.lines.slice(0, 4) }]} />
          </figure>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {shown && (
            <Button className="shadow-press" asChild>
              <Link to={`/requests/${shown.id}`}>
                {shown.status === 'pr_open' ? 'Review' : 'See'} request {shown.number}
              </Link>
            </Button>
          )}
          {hasRepos && (
            <Link to={repo ? `/repos/${repo.id}/rules` : '/repos'} className="text-link">
              {repo ? 'Edit rules' : 'See repos'}
            </Link>
          )}
          <span className="text-sm text-muted-foreground">Nothing merges without a reviewer.</span>
        </div>
      </div>
      {hasRepos && <MetricsPanel repo={repo} metrics={metrics} />}
    </section>
  );
}
