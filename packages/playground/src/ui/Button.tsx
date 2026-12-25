import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'outline';
}

/** Shared by every card. */
export function Button({ variant = 'outline', ...props }: ButtonProps) {
  return <button type="button" className={variant === 'solid' ? 'pg-btn-cramped' : 'pg-btn-outline'} {...props} />;
}
