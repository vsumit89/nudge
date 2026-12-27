import type { HistoryItem } from '@/lib/history';
import { timeAgo } from '@/lib/time';
import { cn } from '@/lib/utils';

const TONE_CLASS: Record<HistoryItem['tone'], string> = {
  neutral: 'bg-muted-foreground',
  active: 'bg-marker',
  review: 'bg-violet-text',
  success: 'bg-success',
  danger: 'bg-destructive',
};

export function RequestHistory({ id, items }: { id?: string; items: HistoryItem[] }) {
  return (
    <ol id={id} className="mt-3 flex animate-card-in flex-col">
      {items.map((item, i) => (
        <li key={item.key} className="relative flex gap-2.5 pb-3 text-xs last:pb-0">
          {i < items.length - 1 && (
            <span className="absolute bottom-0 left-[3px] top-2 w-px bg-line-soft" aria-hidden="true" />
          )}
          <span
            className={cn('relative mt-1 h-[7px] w-[7px] flex-none', TONE_CLASS[item.tone])}
            aria-hidden="true"
          />
          <span className="flex-1 break-words">{item.label}</span>
          <time dateTime={item.at} title={new Date(item.at).toLocaleString()} className="flex-none font-mono text-muted-foreground">
            {timeAgo(item.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
