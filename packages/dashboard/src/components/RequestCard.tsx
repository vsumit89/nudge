import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import type { RequestRecord } from '@nudge/shared';
import { requestHistory } from '@/lib/history';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';
import { RequestHistory } from './RequestHistory';
import { RunMeter } from './RunMeter';
import { RunTime } from './RunTime';
import { StatusPill } from './StatusPill';

export function RequestCard({ request }: { request: RequestRecord }) {
  const [open, setOpen] = useState(false);
  const history = requestHistory(request);
  const latest = history[history.length - 1];
  const run = request.runs[request.runs.length - 1];
  const historyId = `history-${request.id}`;

  return (
    <article className="relative flex animate-card-in cursor-pointer flex-col gap-3 border border-border bg-card p-3.5 transition-colors duration-150 hover:border-violet-text hover:bg-violet-wash">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">#{request.number}</span>
        <StatusPill status={request.status} />
      </div>
      <div>
        <Link
          to={`/requests/${request.id}`}
          className="block break-words text-[15px] leading-snug after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {request.title}
        </Link>
        <div className="mt-1 truncate font-mono text-xs text-muted-foreground" title={`${request.repoId} ${request.pagePath}`}>
          {request.repoId.split('/')[1]} · {request.pagePath}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <RunMeter run={run} className="flex-1" />
        <span className="font-mono text-xs text-muted-foreground">
          <RunTime run={run} />
        </span>
      </div>
      <div className="border-t border-line-row pt-2.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={historyId}
          onClick={() => setOpen(!open)}
          className="relative z-10 flex w-full items-center gap-2 text-left text-xs text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex-1 truncate">{open ? 'History' : latest.label}</span>
          <span className="flex-none font-mono">{timeAgo(latest.at)}</span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 flex-none transition-transform duration-150', open && 'rotate-180')}
            aria-hidden="true"
          />
          <span className="sr-only">{open ? 'Hide history' : 'Show history'}</span>
        </button>
        {open && <RequestHistory id={historyId} items={history} />}
      </div>
    </article>
  );
}
