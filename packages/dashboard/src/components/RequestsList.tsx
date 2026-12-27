import type { RequestRecord } from '@nudge/shared';
import { groupRequests, type GroupBy } from '@/lib/board';
import { cn } from '@/lib/utils';
import { RequestGroupSection } from './RequestGroupSection';
import { REQUEST_COLUMNS } from './RequestRow';

export function RequestsList({ requests, groupBy }: { requests: RequestRecord[]; groupBy: GroupBy }) {
  return (
    <div className="border border-border">
      <div
        aria-hidden="true"
        className={cn(REQUEST_COLUMNS, 'border-b border-line-soft py-2.5 font-mono text-xs text-muted-foreground')}
      >
        <span>id</span>
        <span>request</span>
        <span className="max-md:hidden">status</span>
        <span className="max-lg:hidden">run</span>
        <span className="max-lg:hidden">time</span>
        <span className="max-md:hidden">pr</span>
        <span className="text-right max-lg:hidden">updated</span>
      </div>
      {requests.length === 0 ? (
        <p className="px-[18px] py-6 text-sm text-muted-foreground">No requests match this filter yet.</p>
      ) : (
        groupRequests(requests, groupBy).map((group) => (
          <RequestGroupSection key={`${groupBy}-${group.id}`} group={group} />
        ))
      )}
    </div>
  );
}
