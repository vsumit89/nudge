import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The width and spacing every signed-in page shares. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn('mx-auto flex max-w-page flex-col gap-6 px-8 pb-16 pt-12 max-md:px-4 max-md:pt-8', className)}>
      {children}
    </main>
  );
}
