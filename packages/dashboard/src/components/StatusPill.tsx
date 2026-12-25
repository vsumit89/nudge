import { statusLabel, type RunStatus } from '@nudge/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDuration } from '../api';

export function StatusPill({ status, elapsedSec }: { status: RunStatus; elapsedSec?: number }) {
  const variant =
    status === 'running' || status === 'triaging' || status === 'checking'
      ? 'marker'
      : status === 'pr_open'
      ? 'violet'
      : status === 'merged'
      ? 'success'
      : status === 'needs_human'
      ? 'neutral'
      : status === 'queued'
      ? 'queued'
      : 'danger';

  const dotColor =
    variant === 'marker'
      ? 'bg-marker-dot'
      : variant === 'violet'
      ? 'bg-primary'
      : variant === 'success'
      ? 'bg-success'
      : variant === 'neutral'
      ? 'bg-stone'
      : variant === 'queued'
      ? 'bg-stone opacity-55'
      : 'bg-destructive';

  const label =
    (status === 'running' || status === 'checking' || status === 'triaging') && elapsedSec
      ? `${statusLabel(status)} ${formatDuration(elapsedSec)}`
      : statusLabel(status);

  return (
    <Badge variant={variant}>
      <span className={cn('h-[7px] w-[7px] flex-none rounded-full', dotColor)} aria-hidden="true" />
      {label}
    </Badge>
  );
}
