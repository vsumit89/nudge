import { useSearchParams } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { useRequests } from '@/lib/use-requests';
import { NoReposPrompt } from '../components/NoReposPrompt';
import { Page } from '../components/Page';
import { RepoFilter } from '../components/RepoFilter';
import { RequestsHero } from '../components/RequestsHero';
import { RequestsQueue } from '../components/RequestsQueue';

/** Every repo's requests, or one repo's when it's picked. */
export function RequestsPage({ repos }: { repos: RepoRecord[] }) {
  // In the URL, so coming back from a request keeps it.
  const [params, setParams] = useSearchParams();
  const repo = repos.length === 1 ? repos[0] : repos.find((r) => r.id === params.get('repo'));
  const queue = useRequests(repo?.id ?? '');

  return (
    <Page className="gap-14">
      <RequestsHero repo={repo} hasRepos={repos.length > 0} metrics={queue.metrics} requests={queue.everything} />

      {repos.length === 0 ? (
        <NoReposPrompt />
      ) : (
        <RequestsQueue
          queue={queue}
          filters={
            repos.length > 1 && (
              <RepoFilter
                repos={repos}
                value={repo?.id ?? ''}
                onChange={(id) => setParams(id ? { repo: id } : {}, { replace: true })}
              />
            )
          }
        >
          <div className="flex flex-col gap-1.5">
            <h2 className="text-3xl font-medium">The queue</h2>
            <p className="text-muted-foreground">Every request, its run and its pull request.</p>
          </div>
        </RequestsQueue>
      )}
    </Page>
  );
}
