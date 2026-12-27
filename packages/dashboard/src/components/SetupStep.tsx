import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { RepoSetupStep } from '@nudge/shared';
import { cn } from '@/lib/utils';

/** One thing a repo needs. The box can be clicked when there's something to do or tick. */
export function SetupStep({
  step,
  number,
  next,
  busy,
  label,
  onClick,
  children,
}: {
  step: RepoSetupStep;
  number: number;
  /** The first step that isn't done. */
  next: boolean;
  busy: boolean;
  label: string;
  onClick?: () => void;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-3 border-b border-line-row px-[18px] py-3 last:border-b-0">
      <button
        type="button"
        disabled={!onClick || busy}
        aria-busy={busy || undefined}
        onClick={onClick}
        aria-label={label}
        className={cn(
          'flex h-[22px] w-[22px] flex-none items-center justify-center border font-mono text-[11px] transition-all duration-150 enabled:hover:border-foreground enabled:active:scale-95 aria-busy:animate-blink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          step.done
            ? 'border-primary bg-primary text-primary-foreground'
            : next
              ? 'border-marker text-marker'
              : 'border-input text-muted-foreground'
        )}
      >
        {step.done ? <Check className="h-3 w-3 stroke-[3]" /> : number}
      </button>
      <div className="flex flex-1 flex-col gap-0.5">
        <span className="text-[15px]">{step.title}</span>
        <span className="text-[13px] leading-relaxed text-muted-foreground">{step.description}</span>
        {children && <div className="mt-2 flex flex-col gap-2">{children}</div>}
      </div>
    </li>
  );
}
