import { BOARD_COLUMNS } from '@/lib/board';
import { cn } from '@/lib/utils';
import { Skeleton } from './Skeleton';
import type { RequestsView } from './ViewToggle';

/** The queue's shape while requests load, so nothing jumps when they arrive. */
export function QueueSkeleton({ view }: { view: RequestsView }) {
  const card = (
    <div className="flex flex-col gap-3.5 border border-line-soft p-3.5">
      <Skeleton className="w-1/3" />
      <Skeleton className="w-11/12" />
      <Skeleton className="w-2/3" />
    </div>
  );
  return (
    <div role="status" className="animate-appear">
      <span className="sr-only">Loading requests…</span>
      {view === 'board' ? (
        <div className="flex gap-4 overflow-hidden">
          {BOARD_COLUMNS.map((column, i) => (
            <div key={column.id} className="flex min-w-[238px] flex-1 flex-col border border-line-soft">
              <div className="flex items-center gap-2.5 border-b border-line-soft px-3.5 py-2.5 font-mono text-[13px]">
                <span className={cn('h-2 w-2', column.dotClass)} />
                {column.title}
              </div>
              <div className="flex flex-col gap-2 p-2">
                {card}
                {i % 2 === 0 && card}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="border border-border">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-6 border-b border-line-row px-[18px] py-[18px] last:border-b-0">
              <Skeleton className="w-8" />
              <Skeleton className="flex-1" />
              <Skeleton className="w-24" />
              <Skeleton className="w-40 max-md:hidden" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
