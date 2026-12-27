import type { ReactNode } from 'react';

/** The first line of a repo's tab: what it's for, and its actions on the right. */
export function TabIntro({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <p className="max-w-[640px] text-[17px] leading-snug text-muted-foreground max-md:text-[15px]">{children}</p>
      {actions && <div className="flex flex-wrap items-center gap-x-5 gap-y-3">{actions}</div>}
    </div>
  );
}
