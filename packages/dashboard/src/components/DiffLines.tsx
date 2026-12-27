import type { DiffLine } from '@nudge/shared';
import { cn } from '@/lib/utils';

/** The changed lines of one file. */
export function DiffLines({ lines }: { lines: DiffLine[] }) {
  return (
    <>
      {lines.map((line, i) => (
        <div
          key={i}
          className={cn(
            'flex gap-2.5 whitespace-pre-wrap break-words px-3.5 py-1.5',
            line.kind === 'removed' && 'bg-destructive-tint text-destructive',
            line.kind === 'added' && 'bg-success-tint text-success'
          )}
        >
          <span className="min-w-[2ch] flex-none select-none">{line.lineNumber ?? ''}</span>
          <span className="w-[1ch] flex-none">
            {line.kind === 'removed' ? '-' : line.kind === 'added' ? '+' : ' '}
          </span>
          <span className="min-w-0 break-words">{line.text}</span>
        </div>
      ))}
    </>
  );
}
