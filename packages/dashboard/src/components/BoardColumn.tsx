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
      className="flex min-w-[232px] flex-1 snap-start flex-col gap-2.5 rounded-xl bg-surface-nav p-2.5"
    >
      <h2 className="flex items-center gap-2 px-1.5 pt-1 text-[13px] font-semibold">
        <span className={cn('h-2 w-2 flex-none rounded-full', column.dotClass)} aria-hidden="true" />
        {column.title}
        <span className="ml-auto font-mono text-xs font-normal text-muted-foreground">
          {requests.length}
        </span>
      </h2>
      {requests.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-muted-foreground">
          {column.hint}
        </p>
      ) : (
        requests.map((req) => <RequestCard key={req.id} request={req} />)
      )}
    </section>
  );
}
