import { useId } from 'react';
import { cn } from '@/lib/utils';

/** A number to type, with the usual choices one click away. Null means no limit. */
export function LimitField({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: number | null;
  choices: number[];
  onChange: (next: number | null) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2.5 bg-card px-[18px] py-4">
      <span className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm">
          {label}
        </label>
        <input
          id={id}
          type="number"
          min={1}
          value={value ?? ''}
          placeholder="none"
          onChange={(e) => onChange(Number.parseInt(e.target.value, 10) || 1)}
          className="h-9 w-24 border border-transparent bg-transparent px-1.5 text-right font-display text-[30px] font-black leading-none text-violet-text transition-colors [appearance:textfield] placeholder:font-mono placeholder:text-[13px] placeholder:font-normal placeholder:text-muted-foreground hover:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-inner-spin-button]:appearance-none"
        />
      </span>
      <span className="flex" role="group" aria-label={`${label}, usual values`}>
        {[...choices, null].map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={choice === value}
            onClick={() => onChange(choice)}
            className={cn(
              '-ml-px h-8 min-w-11 border px-3 font-mono text-[13px] transition-colors duration-150 first:ml-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              choice === value
                ? 'border-foreground bg-foreground text-background'
                : 'border-input text-muted-foreground enabled:hover:bg-secondary enabled:hover:text-foreground'
            )}
          >
            {choice ?? 'No limit'}
          </button>
        ))}
      </span>
    </div>
  );
}
