import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RequestGroup } from '@/lib/board';
import { cn } from '@/lib/utils';
import { RequestRow } from './RequestRow';

export function RequestGroupSection({ group }: { group: RequestGroup }) {
  const [open, setOpen] = useState(true);
  return (
    <section aria-label={group.title}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 border-b border-border-subtle bg-surface-nav px-4 py-2 text-left text-[13px] font-semibold transition-colors duration-150 hover:bg-secondary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ChevronDown
            className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform duration-150', !open && '-rotate-90')}
            aria-hidden="true"
          />
          {group.dotClass && <span className={cn('h-2 w-2 rounded-full', group.dotClass)} aria-hidden="true" />}
          {group.title}
          <span className="font-mono text-xs font-normal text-muted-foreground">{group.requests.length}</span>
        </button>
      </h2>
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
