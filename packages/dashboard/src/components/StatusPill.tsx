import { statusLabel, type RunStatus } from '@nudge/shared';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { STATUS_TONE, type StatusTone } from '@/lib/status';
import { cn } from '@/lib/utils';

const TEXT: Record<StatusTone, string> = {
  working: 'text-marker',
  review: 'text-violet-text',
  done: 'text-success',
  stopped: 'text-destructive',
  quiet: 'text-muted-foreground',
};

const BOX: Record<StatusTone, BadgeProps['variant']> = {
  working: 'marker',
  review: 'violet',
  done: 'success',
  stopped: 'danger',
  quiet: 'neutral',
};

/** A run's status: a coloured square and word, or in a tinted box where it stands alone. */
export function StatusPill({ status, boxed = false }: { status: RunStatus; boxed?: boolean }) {
  const tone = STATUS_TONE[status];
  const label = statusLabel(status);
  if (boxed) {
    return (
      <Badge variant={BOX[tone]} className="lowercase">
        {label}
      </Badge>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-2 whitespace-nowrap font-mono text-xs lowercase', TEXT[tone])}>
      <span className={cn('h-2 w-2 flex-none bg-current', tone === 'working' && 'animate-blink')} aria-hidden="true" />
      {label}
    </span>
  );
}
