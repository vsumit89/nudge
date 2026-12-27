import type { Token } from '@nudge/shared';
import { cn } from '@/lib/utils';

/** A small picture of what a token does. Values the browser can't read just show an empty box. */
export function TokenPreview({
  token,
  className,
}: {
  token: Pick<Token, 'group' | 'value' | 'resolved'>;
  className?: string;
}) {
  const value = token.resolved ?? token.value;
  const box = cn('grid h-10 w-10 flex-none place-items-center overflow-hidden border border-input bg-card', className);

  switch (token.group) {
    case 'color':
    case 'gradient':
      return <span className={box} style={{ background: value }} aria-hidden="true" />;
    case 'space':
      return (
        <span className={box} aria-hidden="true">
          <span className="h-4 max-w-[80%] bg-violet-text" style={{ width: value }} />
        </span>
      );
    case 'radius':
      return (
        <span className={box} aria-hidden="true">
          <span className="h-3/5 w-3/5 border-2 border-violet-text bg-violet-tint" style={{ borderRadius: value }} />
        </span>
      );
    case 'font':
      return (
        <span className={box} aria-hidden="true">
          <span className="leading-none" style={{ fontSize: `min(${value}, 26px)` }}>
            Ag
          </span>
        </span>
      );
    case 'shadow':
      // Most shadows are made for a light page, so show it on one.
      return (
        <span className={cn(box, 'bg-foreground')} aria-hidden="true">
          <span className="h-1/2 w-1/2 bg-foreground" style={{ boxShadow: value }} />
        </span>
      );
    default:
      return (
        <span className={cn(box, 'font-mono text-xs text-muted-foreground')} aria-hidden="true">
          –
        </span>
      );
  }
}
