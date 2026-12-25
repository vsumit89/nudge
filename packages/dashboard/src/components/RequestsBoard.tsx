import type { RequestRecord } from '@nudge/shared';
import { BOARD_COLUMNS, groupByColumn } from '@/lib/board';
import { BoardColumn } from './BoardColumn';

/** Cards move by themselves as runs progress, so there is no drag and drop. */
export function RequestsBoard({ requests }: { requests: RequestRecord[] }) {
  const groups = groupByColumn(requests);
  return (
    <div className="-mx-1 flex snap-x items-start gap-3.5 overflow-x-auto px-1 pb-2">
      {BOARD_COLUMNS.map((column) => (
        <BoardColumn key={column.id} column={column} requests={groups[column.id]} />
      ))}
    </div>
  );
}
