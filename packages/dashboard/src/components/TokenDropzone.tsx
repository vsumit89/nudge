import { useState } from 'react';
import { cn } from '@/lib/utils';

/** Pick or drop token files, one or several. */
export function TokenDropzone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length) onFiles(files);
  };
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        'relative flex min-h-[60px] flex-[1_1_420px] cursor-pointer items-center justify-between gap-4 border border-dashed px-4 py-2.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-ring hover:border-violet-text hover:bg-violet-wash',
        over ? 'border-violet-text bg-violet-wash' : 'border-input'
      )}
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px]">Drop token files here</span>
        <span className="font-mono text-xs text-muted-foreground">
          JSON (W3C, Style Dictionary, Tokens Studio) or CSS variables
        </span>
      </span>
      <span className="flex-none font-mono text-[13px] text-violet-text">browse</span>
      <input
        type="file"
        multiple
        accept=".json,.css,application/json,text/css"
        aria-label="Upload token files"
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = ''; // so the same files can be picked again
        }}
      />
    </label>
  );
}
