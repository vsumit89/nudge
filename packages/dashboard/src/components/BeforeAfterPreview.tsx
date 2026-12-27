import { cn } from '@/lib/utils';

const BUTTON = 'border border-input px-3 py-[7px] text-[13px]';
const MAIN = 'border border-foreground bg-foreground text-background';

/** A drawing of a fix, until runs take real screenshots. */
export function BeforeAfterPreview() {
  return (
    <div className="grid sm:grid-cols-2">
      {(['before', 'after'] as const).map((side) => {
        const after = side === 'after';
        return (
          <div
            key={side}
            className={cn(
              'flex flex-col gap-3.5 px-6 py-7',
              after ? 'bg-violet-wash outline outline-1 -outline-offset-1 outline-primary' : 'border-line-soft max-sm:border-b sm:border-r'
            )}
          >
            <span className={cn('font-mono text-xs', after ? 'text-violet-text' : 'text-muted-foreground')}>{side}</span>
            <span className="text-[22px] font-semibold">
              Team{' '}
              <span className={cn('text-[13px] font-normal text-muted-foreground', !after && 'relative top-1')}>
                $12 / seat / month
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className={cn(MAIN, after ? 'px-3 py-[7px] text-[13px]' : 'px-[7px] py-[3px] text-[11px]')}>
                Upgrade plan
              </span>
              <span className={BUTTON}>Manage seats</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
