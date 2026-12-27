import { useEffect, useRef } from 'react';
import type { SlashItem } from '@/lib/slash-blocks';
import { cn } from '@/lib/utils';

/** What "/" offers. The text box keeps focus and drives it with the arrow keys. */
export function SlashMenu({
  id,
  items,
  active,
  top,
  onHover,
  onPick,
}: {
  id: string;
  items: SlashItem[];
  active: number;
  top: number;
  onHover: (index: number) => void;
  onPick: (item: SlashItem) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // Near the bottom of the screen, bring the whole menu into view.
  useEffect(() => {
    if (top) box.current?.scrollIntoView({ block: 'nearest' });
  }, [top]);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <div
      ref={box}
      style={{ top }}
      onMouseDown={(e) => e.preventDefault()} // keep typing focus
      className="absolute left-[18px] z-20 scroll-mb-4 w-[340px] max-w-[calc(100%-36px)] animate-card-in border border-border bg-secondary shadow-float"
    >
      <div ref={list} id={id} role="listbox" aria-label="Insert" className="max-h-[320px] overflow-y-auto p-1.5">
        {items.map((item, i) => (
          <div key={`${item.group} ${item.title}`} role="presentation">
            {item.group !== items[i - 1]?.group && (
              <div role="presentation" className="px-2 pb-1.5 pt-2.5 text-xs text-muted-foreground">
                {item.group}
              </div>
            )}
            <div
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => i !== active && onHover(i)}
              onClick={() => onPick(item)}
              className={cn('flex cursor-pointer items-center gap-2.5 px-2 py-1.5', i === active && 'bg-violet-tint')}
            >
              <span
                className={cn(
                  'flex h-[34px] w-[34px] flex-none items-center justify-center border bg-card',
                  i === active ? 'border-violet-line text-violet-soft' : 'border-line-soft text-muted-foreground'
                )}
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col leading-snug">
                <span className="truncate text-sm">{item.title}</span>
                <span className="truncate text-xs text-muted-foreground">{item.hint}</span>
              </span>
              {item.sign && <span className="ml-auto flex-none font-mono text-xs text-muted-foreground">{item.sign}</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-3.5 border-t border-line-soft px-3.5 py-1.5 text-xs text-muted-foreground" aria-hidden="true">
        <span>↑↓ choose</span>
        <span>↵ insert</span>
        <span>esc close</span>
      </div>
    </div>
  );
}
