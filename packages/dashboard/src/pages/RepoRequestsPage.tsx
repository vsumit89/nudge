import type { RepoRecord } from '@nudge/shared';
import { useRequests } from '@/lib/use-requests';
import { RequestsQueue } from '../components/RequestsQueue';

/** One repo's requests. */
export function RepoRequestsPage({ repo }: { repo: RepoRecord }) {
  return (
    <RequestsQueue queue={useRequests(repo.id)}>
      <p className="text-[17px] leading-snug text-muted-foreground max-md:text-[15px]">
        What people sent from this repo&apos;s pages.
      </p>
    </RequestsQueue>
  );
}
