import type { RepoRecord } from '@nudge/shared';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';

/** Whether the running site has source labels, as the extension last saw it. */
export function SourceStatus({ labels }: { labels: RepoRecord['sourceLabels'] }) {
  const tone = !labels ? 'text-muted-foreground' : labels.found ? 'text-success' : 'text-destructive';
  return (
    <span className={cn('font-mono text-[13px]', tone)}>
      {!labels ? 'Not checked yet' : labels.found ? 'Found' : 'Missing'}
      {labels && <span className="text-muted-foreground"> {timeAgo(labels.checkedAt)}</span>}
    </span>
  );
}
