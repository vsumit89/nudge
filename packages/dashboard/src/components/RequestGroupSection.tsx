import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RequestGroup } from '@/lib/board';
import { cn } from '@/lib/utils';
import { RequestRow } from './RequestRow';

export function RequestGroupSection({ group }: { group: RequestGroup }) {
  const [open, setOpen] = useState(true);
  return (
    <section aria-label={group.title} className="border-b border-line-soft last:border-b-0">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            'flex w-full items-center gap-2.5 bg-card px-[18px] py-2 text-left font-mono text-[13px] transition-colors duration-150 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            open && 'border-b border-line-row'
          )}
        >
          <ChevronDown
            className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform duration-150', !open && '-rotate-90')}
            aria-hidden="true"
          />
          {group.dotClass && <span className={cn('h-2 w-2', group.dotClass)} aria-hidden="true" />}
          {group.title}
          <span className="text-muted-foreground">{group.requests.length}</span>
        </button>
      </h3>
      {open && (
        <ul>
          {group.requests.map((req) => (
            <RequestRow key={req.id} request={req} />
          ))}
        </ul>
      )}
    </section>
  );
}
