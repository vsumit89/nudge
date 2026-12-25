import type { DiffFile } from '@nudge/shared';
import { cn } from '@/lib/utils';

export function DiffBlock({ files }: { files: DiffFile[] }) {
  if (!files.length) {
    return <p className="text-sm text-muted-foreground">No code changes yet.</p>;
  }
  return (
    <div className="flex flex-col gap-2.5">
      {files.map((file) => (
        <div
          key={file.path}
          className="overflow-hidden rounded-md border border-border-subtle font-mono text-xs leading-7"
        >
          <div className="border-b border-border-subtle bg-paper px-3 py-1.5 text-muted-foreground">
            {file.path}
          </div>
          {file.lines.map((line, i) => (
            <div
              key={`${file.path}-${i}`}
              className={cn(
                'flex gap-2.5 px-3 whitespace-pre-wrap break-words',
                line.kind === 'removed' && 'bg-destructive-tint text-destructive',
                line.kind === 'added' && 'bg-success-tint text-success'
              )}
            >
              <span className="w-7 flex-none select-none text-right opacity-65">
                {line.lineNumber ?? ''}
              </span>
              <span className="w-3 flex-none">
                {line.kind === 'removed' ? '−' : line.kind === 'added' ? '+' : ' '}
              </span>
              <span>{line.text}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
