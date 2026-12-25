import { Link } from 'react-router-dom';
import type { RequestRecord } from '@nudge/shared';
import { requestHistory } from '@/lib/history';
import { timeAgo } from '@/lib/time';
import { StatusPill } from './StatusPill';

/** One dense line. Less important columns drop away as the screen narrows. */
export function RequestRow({ request }: { request: RequestRecord }) {
  const history = requestHistory(request);
  const latest = history[history.length - 1];
  const run = request.runs[request.runs.length - 1];
  return (
    <li className="relative flex animate-card-in items-center gap-3 border-b border-border-row px-4 py-2.5 text-[13px] transition-colors duration-150 hover:bg-surface-hover">
      <span className="w-10 flex-none font-mono text-xs text-muted-foreground">#{request.number}</span>
      <Link
        to={`/requests/${request.id}`}
        className="flex-1 truncate font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-ring"
      >
        {request.title}
      </Link>
      <span className="w-[210px] flex-none truncate text-xs text-muted-foreground max-lg:hidden">{latest.label}</span>
      <span className="w-[130px] flex-none truncate font-mono text-xs text-muted-foreground max-lg:hidden">
        {request.pagePath}
      </span>
      <span className="w-[72px] flex-none truncate text-muted-foreground max-md:hidden">{request.createdBy}</span>
      <span className="flex w-[150px] flex-none max-md:w-auto">
        <StatusPill status={request.status} elapsedSec={run?.elapsedSec} />
      </span>
      <time
        dateTime={latest.at}
        title={new Date(latest.at).toLocaleString()}
        className="w-14 flex-none text-right text-xs text-muted-foreground max-md:hidden"
      >
        {timeAgo(latest.at)}
      </time>
    </li>
  );
}
