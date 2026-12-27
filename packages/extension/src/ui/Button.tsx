import type { ButtonHTMLAttributes } from 'react';
import { Blocks } from './Blocks';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The one main action of a screen. */
  main?: boolean;
  /** Shows moving blocks and can't be pressed again. */
  busy?: boolean;
}

export function Button({ main, busy, disabled, children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={main ? 'btn main' : 'btn'}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy && <Blocks />}
      {children}
    </button>
  );
}
