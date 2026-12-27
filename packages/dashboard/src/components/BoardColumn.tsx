import type { RequestRecord } from '@nudge/shared';
import type { BoardColumnMeta } from '@/lib/board';
import { cn } from '@/lib/utils';
import { RequestCard } from './RequestCard';

export function BoardColumn({
  column,
  requests,
}: {
  column: BoardColumnMeta;
  requests: RequestRecord[];
}) {
  return (
    <section
      aria-label={column.title}
      className="flex min-w-[238px] flex-1 snap-start flex-col border border-line-soft"
    >
      <h3 className="flex items-center gap-2.5 border-b border-line-soft px-3.5 py-2.5 font-mono text-[13px]">
        <span className={cn('h-2 w-2 flex-none', column.dotClass)} aria-hidden="true" />
        {column.title}
        <span className="ml-auto text-muted-foreground">{requests.length}</span>
      </h3>
      <div className="flex flex-col gap-2 p-2">
        {requests.length === 0 ? (
          <p className="px-3 py-7 text-center font-mono text-xs text-faint">{column.hint}</p>
        ) : (
          requests.map((req) => <RequestCard key={req.id} request={req} />)
        )}
      </div>
    </section>
  );
}
