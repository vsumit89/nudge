import type { ReactNode } from 'react';

/** A page's dot-matrix title, one line about it, and its actions on the right. */
export function PageTitle({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex max-w-[680px] flex-col gap-2">
        <h1 className="break-words font-display text-[56px] font-black leading-none max-md:text-[40px]">{title}</h1>
        {children && <p className="text-[17px] leading-snug text-muted-foreground max-md:text-[15px]">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-x-5 gap-y-3">{actions}</div>}
    </div>
  );
}
