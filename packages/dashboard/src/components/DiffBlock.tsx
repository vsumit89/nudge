import type { DiffFile } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { DiffLines } from './DiffLines';

/** Changed lines, file by file. */
export function DiffBlock({ files, className }: { files: DiffFile[]; className?: string }) {
  return (
    <div className={cn('font-mono text-[13px]', className)}>
      {files.map((file) => (
        <div key={file.path} className="border-t border-line-row first:border-t-0">
          <div className="break-words bg-card px-3.5 py-2 text-muted-foreground">{file.path}</div>
          <DiffLines lines={file.lines} />
        </div>
      ))}
    </div>
  );
}
