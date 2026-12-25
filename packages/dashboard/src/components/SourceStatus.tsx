import type { RepoRecord } from '@nudge/shared';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';

/** Whether the running site has source labels, as the extension last saw it. */
export function SourceStatus({ labels }: { labels: RepoRecord['sourceLabels'] }) {
  const tone = !labels ? 'text-muted-foreground' : labels.found ? 'text-success' : 'text-destructive';
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium', tone)}>
      <span className="h-[7px] w-[7px] flex-none rounded-full bg-current" aria-hidden="true" />
      {!labels ? 'Not checked yet' : labels.found ? 'Found' : 'Missing'}
      {labels && <span className="font-normal text-muted-foreground">{timeAgo(labels.checkedAt)}</span>}
    </span>
  );
}
