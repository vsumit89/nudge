import { useEffect, useRef } from 'react';
import type { SandboxEvent } from '@nudge/shared';
import { Loading } from './Loading';
import { SandboxLine } from './SandboxLine';

const NEAR_END = 40; // px

/** What happened inside the sandbox, as a terminal. It follows new lines unless you've scrolled up. */
export function SandboxLog({ items, live }: { items: SandboxEvent[] | null; live: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    if (live && following.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [items, live]);

  if (!items) return <Loading label="loading the sandbox log" />;
  if (items.length === 0) return <p className="px-[18px] py-4 text-sm text-muted-foreground">No sandbox was started.</p>;
  return (
    <div
      ref={box}
      role="log"
      aria-label="Sandbox terminal"
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget;
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END;
      }}
      className="h-full overflow-y-auto bg-background px-[18px] py-3 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {items.map((event) => (
        <SandboxLine key={event.position} event={event} live={live} />
      ))}
    </div>
  );
}
