import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Blocks } from '@/components/Blocks';

const buttonVariants = cva(
  'inline-flex flex-none items-center justify-center gap-2 whitespace-nowrap font-mono font-medium transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // Sits on a hard edge, and pushes down onto it.
        default:
          'bg-primary text-primary-foreground shadow-press-sm hover:bg-primary-dark active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:shadow-none',
        inverse: 'bg-foreground text-background hover:bg-foreground/85 active:scale-[0.98]',
        'destructive-outline': 'border border-destructive-line bg-destructive-tint text-destructive hover:border-destructive active:scale-[0.98]',
        outline: 'border border-input bg-card text-foreground hover:border-muted-foreground hover:bg-secondary active:scale-[0.98]',
        ghost: 'text-muted-foreground hover:bg-secondary hover:text-foreground active:scale-[0.98]',
      },
      size: {
        default: 'h-11 px-5 text-[15px]',
        sm: 'h-9 px-4 text-[13px]',
        xs: 'h-7 px-2.5 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows moving blocks and can't be pressed again. Not for asChild. */
  busy?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, busy, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={asChild ? undefined : disabled || busy}
        aria-busy={busy || undefined}
        {...props}
      >
        {busy ? (
          <>
            <Blocks />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
