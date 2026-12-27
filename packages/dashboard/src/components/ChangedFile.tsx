import { useId, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { DiffFile } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { DiffLines } from './DiffLines';

/** One changed file. Its code shows once it's opened. */
export function ChangedFile({ file }: { file: DiffFile }) {
  const [open, setOpen] = useState(false);
  const codeId = useId();
  return (
    <li className="border-t border-line-row font-mono text-[13px] first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={codeId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2.5 bg-card px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-secondary active:bg-line-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn('h-4 w-4 flex-none text-muted-foreground transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-90')}
        />
        <span className="min-w-0 flex-1 break-words">{file.path}</span>
        <span className="flex-none">
          <span className="text-success">+{file.additions}</span> <span className="text-destructive">−{file.deletions}</span>
        </span>
      </button>
      <div id={codeId} hidden={!open} className="border-t border-line-row">
        {open && <DiffLines lines={file.lines} />}
      </div>
    </li>
  );
}
