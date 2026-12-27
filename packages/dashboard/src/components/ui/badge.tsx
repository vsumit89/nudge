import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-xs whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        violet: 'bg-violet-tint text-violet-soft',
        marker: 'bg-marker-tint text-marker',
        success: 'bg-success-tint text-success',
        danger: 'bg-destructive-tint text-destructive',
        neutral: 'bg-secondary text-muted-foreground',
        queued: 'bg-secondary text-muted-foreground',
        path: 'border border-violet-line bg-violet-wash px-2.5 py-1 text-[13px] text-violet-soft',
        'path-blocked': 'border border-destructive-line bg-destructive-tint px-2.5 py-1 text-[13px] text-destructive',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
