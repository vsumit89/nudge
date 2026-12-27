import type { ConfigLine } from '@/lib/rules';
import { cn } from '@/lib/utils';

/** Every rule as it will be saved, with unsaved changes marked like a diff. */
export function RulesConfig({ lines }: { lines: ConfigLine[] }) {
  const changed = lines.filter((l) => l.changed).length;
  return (
    <figure className="border border-border bg-card font-mono text-[13px]">
      <figcaption className="flex justify-between gap-3 border-b border-line-soft px-3.5 py-2.5 text-muted-foreground">
        <span>all rules</span>
        <span className={changed ? 'text-success' : undefined}>{changed} changed</span>
      </figcaption>
      <div className="py-1.5">
        {lines.map((line, i) => (
          <div
            key={i}
            className={cn(
              'break-words py-[3px] pl-[4ch] pr-3.5 -indent-[2ch] transition-colors duration-150',
              line.heading ? 'text-violet-text' : line.changed ? 'bg-success-tint pl-[6ch] text-success' : 'pl-[6ch]'
            )}
          >
            {line.changed ? '+ ' : line.heading ? '' : <span className="inline-block w-[2ch]" />}
            {line.text}
          </div>
        ))}
      </div>
    </figure>
  );
}
