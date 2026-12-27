import { cn } from '@/lib/utils';

/** A stand-in for text or a number that's still loading. */
export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('block h-3.5 animate-breathe bg-line-soft', className)} aria-hidden="true" />;
}
