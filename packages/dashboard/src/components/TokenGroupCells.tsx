import type { Token, TokenGroup } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { GROUPS } from '../lib/tokens';

/** How many tokens each category has. Picking one filters the table. */
export function TokenGroupCells({
  tokens,
  active,
  onPick,
}: {
  tokens: Token[];
  active: TokenGroup | null;
  onPick: (group: TokenGroup | null) => void;
}) {
  const cells = [
    { id: null, label: 'All', property: 'every token', text: 'text-foreground', count: tokens.length },
    ...GROUPS.map((g) => ({ ...g, count: tokens.filter((t) => t.group === g.id).length })).filter((g) => g.count),
  ];
  return (
    <div
      role="group"
      aria-label="Categories"
      // The lines between cells are the gaps, so they hold however the cells wrap.
      className="flex flex-wrap gap-px border border-border bg-line-soft"
    >
      {cells.map((cell) => (
        <button
          key={cell.label}
          type="button"
          aria-pressed={active === cell.id}
          onClick={() => onPick(cell.id)}
          className={cn(
            'flex flex-[1_1_130px] flex-col gap-1 px-4 py-3.5 text-left transition-colors duration-150 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            active === cell.id
              ? 'bg-violet-wash shadow-[inset_0_-3px_0_var(--color-violet-text)]'
              : 'bg-background hover:bg-secondary'
          )}
        >
          <span className="text-sm">{cell.label}</span>
          <span className={cn('order-first font-display text-[34px] font-black leading-none', cell.text)}>
            {cell.count}
          </span>
          <span className="truncate font-mono text-[11px] text-muted-foreground">{cell.property || 'no property'}</span>
        </button>
      ))}
    </div>
  );
}
