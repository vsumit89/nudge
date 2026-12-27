import { Link } from 'react-router-dom';
import type { RequestRecord } from '@nudge/shared';
import { requestHistory } from '@/lib/history';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';
import { RunMeter } from './RunMeter';
import { RunTime } from './RunTime';
import { StatusPill } from './StatusPill';

/** The list's columns. The run, time and age drop away as the screen narrows. */
export const REQUEST_COLUMNS =
  'grid grid-cols-[36px_minmax(0,1fr)] items-center gap-3 px-[18px] md:gap-4 md:grid-cols-[52px_minmax(0,1fr)_150px_64px] lg:grid-cols-[52px_minmax(0,2fr)_150px_minmax(180px,1fr)_56px_64px_72px]';

export function RequestRow({ request }: { request: RequestRecord }) {
  const history = requestHistory(request);
  const latest = history[history.length - 1];
  const run = request.runs[request.runs.length - 1];
  const notes = request.notes.length === 1 ? '1 note' : `${request.notes.length} notes`;
  return (
    <li
      className={cn(
        REQUEST_COLUMNS,
        'relative animate-card-in border-b border-line-row py-3 font-mono text-[13px] transition-colors duration-150 last:border-b-0 hover:bg-secondary'
      )}
    >
      <span className="text-muted-foreground">#{request.number}</span>
      <span className="flex flex-col gap-0.5">
        <Link
          to={`/requests/${request.id}`}
          className="font-sans md:truncate text-[15px] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          {request.title}
        </Link>
        <span className="truncate text-xs text-muted-foreground">
          {request.repoId} · {request.pagePath} · {request.createdBy} · {notes}
        </span>
        <span className="mt-1 md:hidden">
          <StatusPill status={request.status} />
        </span>
      </span>
      <span className="max-md:hidden">
        <StatusPill status={request.status} />
      </span>
      <RunMeter run={run} className="max-lg:hidden" />
      <span className="max-lg:hidden"><RunTime run={run} /></span>
      <span className={cn('max-md:hidden', request.prNumber ? 'text-violet-text' : 'text-muted-foreground')}>
        {request.prNumber ? `#${request.prNumber}` : '–'}
      </span>
      <time
        dateTime={latest.at}
        title={`${latest.label}, ${new Date(latest.at).toLocaleString()}`}
        className="text-right text-xs text-muted-foreground max-lg:hidden"
      >
        {timeAgo(latest.at)}
      </time>
    </li>
  );
}
