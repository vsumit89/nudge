import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        violet: 'bg-primary-tint text-primary-dark',
        marker: 'bg-marker-tint text-marker-text',
        success: 'bg-success-tint text-success',
        danger: 'bg-destructive-tint text-destructive',
        neutral: 'bg-surface-nav text-stone',
        queued: 'bg-surface-nav text-stone',
        outline: 'border border-input bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
