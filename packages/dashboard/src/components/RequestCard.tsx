import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import type { RequestRecord } from '@nudge/shared';
import { requestHistory } from '@/lib/history';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';
import { RequestHistory } from './RequestHistory';
import { StatusPill } from './StatusPill';

export function RequestCard({ request }: { request: RequestRecord }) {
  const [open, setOpen] = useState(false);
  const history = requestHistory(request);
  const latest = history[history.length - 1];
  const run = request.runs[request.runs.length - 1];
  const historyId = `history-${request.id}`;

  return (
    <article className="relative animate-card-in cursor-pointer rounded-lg border border-border-subtle bg-card p-3.5 transition-all duration-150 hover:-translate-y-px hover:border-line hover:shadow-card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">#{request.number}</span>
        <StatusPill status={request.status} elapsedSec={run?.elapsedSec} />
      </div>
      <Link
        to={`/requests/${request.id}`}
        className="block rounded-sm text-sm font-semibold leading-snug underline-offset-4 transition-colors hover:text-primary hover:underline after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-ring"
      >
        {request.title}
      </Link>
      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">{request.pagePath}</div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={historyId}
        onClick={() => setOpen(!open)}
        className="relative z-10 mt-3 flex w-full items-center gap-2 rounded-sm border-t border-border-row pt-2.5 text-left text-xs text-muted-foreground transition-all duration-150 hover:text-foreground active:scale-[0.99] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <span className="flex-1 truncate">{open ? 'History' : latest.label}</span>
        <span className="flex-none">{timeAgo(latest.at)}</span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 flex-none transition-transform duration-150', open && 'rotate-180')}
          aria-hidden="true"
        />
        <span className="sr-only">{open ? 'Hide history' : 'Show history'}</span>
      </button>
      {open && <RequestHistory id={historyId} items={history} />}
    </article>
  );
}
