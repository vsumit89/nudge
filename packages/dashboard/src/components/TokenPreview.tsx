import type { Token } from '@nudge/shared';

/** A small picture of what a token does. Values the browser can't read just show an empty box. */
export function TokenPreview({ token }: { token: Pick<Token, 'group' | 'value' | 'resolved'> }) {
  const value = token.resolved ?? token.value;
  const box = 'grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-md border border-line bg-card';

  switch (token.group) {
    case 'color':
    case 'gradient':
      return <span className={box} style={{ background: value }} aria-hidden="true" />;
    case 'space':
      return (
        <span className={box} aria-hidden="true">
          <span className="h-4 max-w-[34px] bg-primary" style={{ width: value }} />
        </span>
      );
    case 'radius':
      return (
        <span className={box} aria-hidden="true">
          <span className="h-6 w-6 border-2 border-primary bg-primary-tint" style={{ borderRadius: value }} />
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
      return (
        <span className={box} aria-hidden="true">
          <span className="h-5 w-5 rounded-sm bg-card" style={{ boxShadow: value }} />
        </span>
      );
    default:
      return (
        <span className={`${box} font-mono text-xs text-muted-foreground`} aria-hidden="true">
          –
        </span>
      );
  }
}
