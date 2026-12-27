import { cn } from '@/lib/utils';

/** Nudge's spinner: blocks that light up one after another. */
export function Blocks({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <span className={cn('inline-flex flex-none gap-0.5', className)} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="h-3 w-[7px] animate-wait bg-current" style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
  );
}
