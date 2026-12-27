import { useState, type ReactNode } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { GroupBy } from '@/lib/board';
import type { RequestFilter, RequestQueue } from '@/lib/use-requests';
import { cn } from '@/lib/utils';
import { GroupBySelect } from './GroupBySelect';
import { QueueSkeleton } from './QueueSkeleton';
import { RequestsBoard } from './RequestsBoard';
import { RequestsList } from './RequestsList';
import { ViewToggle, type RequestsView } from './ViewToggle';

const VIEW_KEY = 'nudge.requests.view';
const GROUP_KEY = 'nudge.requests.groupBy';

function savedGroupBy(): GroupBy {
  const saved = localStorage.getItem(GROUP_KEY);
  return saved === 'person' || saved === 'page' ? saved : 'status';
}

/** Requests as a board or a list, with filters. `children` introduces them. */
export function RequestsQueue({ queue, filters, children }: { queue: RequestQueue; filters?: ReactNode; children: ReactNode }) {
  const [view, setView] = useState<RequestsView>(() => (localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board'));
  const [groupBy, setGroupBy] = useState<GroupBy>(savedGroupBy);
  const { requests } = queue;

  const changeView = (next: RequestsView) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };
  const changeGroupBy = (next: GroupBy) => {
    setGroupBy(next);
    localStorage.setItem(GROUP_KEY, next);
  };

  return (
    <section aria-label="Requests" className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {children}
        <div className="flex flex-wrap items-center gap-3">
          {filters}
          {view === 'list' && <GroupBySelect value={groupBy} onChange={changeGroupBy} />}
          <Tabs value={queue.filter} onValueChange={(v) => queue.setFilter(v as RequestFilter)}>
            <TabsList aria-label="Show">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="needs_review">Needs review</TabsTrigger>
              <TabsTrigger value="mine">Mine</TabsTrigger>
            </TabsList>
          </Tabs>
          <ViewToggle value={view} onChange={changeView} />
        </div>
      </div>

      {queue.starting ? (
        <QueueSkeleton view={view} />
      ) : queue.error && requests.length === 0 ? (
        <p role="alert" className="py-10 text-center text-sm text-destructive">
          {queue.error}
        </p>
      ) : (
        // Another filter keeps the old list, dimmed, until the new one is here.
        <div aria-busy={queue.changing} className={cn('transition-opacity duration-150', queue.changing && 'opacity-40')}>
          {view === 'board' ? <RequestsBoard requests={requests} /> : <RequestsList requests={requests} groupBy={groupBy} />}
        </div>
      )}
    </section>
  );
}
