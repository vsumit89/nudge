import { cn } from '@/lib/utils';

/** A row of blocks, filled up to a share from 0 to 1. Any amount above zero fills at least one. */
export function Meter({
  value,
  blocks = 24,
  label,
  className,
}: {
  value: number;
  blocks?: number;
  label: string;
  className?: string;
}) {
  const share = Math.min(1, Math.max(0, value));
  const filled = share > 0 ? Math.max(1, Math.round(share * blocks)) : 0;
  return (
    <div role="img" aria-label={label} className={cn('flex gap-1', className)}>
      {Array.from({ length: blocks }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-4 flex-1 border transition-colors duration-300',
            i < filled ? 'border-violet-text bg-violet-text' : 'border-line-soft'
          )}
        />
      ))}
    </div>
  );
}
