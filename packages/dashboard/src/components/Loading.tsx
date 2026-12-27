import { cn } from '@/lib/utils';
import { Blocks } from './Blocks';

/** Fills a place while its content is on the way. Shows after a moment, so quick loads don't flicker. */
export function Loading({ label, className }: { label: string; className?: string }) {
  return (
    <p
      role="status"
      className={cn(
        'flex animate-appear flex-col items-center gap-4 py-16 font-mono text-[13px] text-muted-foreground',
        className
      )}
    >
      <Blocks count={12} className="gap-1 text-violet-text [&>span]:h-4 [&>span]:w-3" />
      {label}
    </p>
  );
}
