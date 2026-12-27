import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';

/** One part of a repo, with a short note such as a count. `alert` colours a note that needs doing. */
export function RepoTab({ to, note, alert, children }: { to: string; note?: string; alert?: boolean; children: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          '-mb-px flex items-baseline gap-2 border-b-2 pb-2.5 pt-1 font-mono text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isActive
            ? 'border-violet-text text-foreground'
            : 'border-transparent text-muted-foreground hover:border-input hover:text-foreground'
        )
      }
    >
      {children}
      {note && <span className={cn('text-xs', alert ? 'text-marker' : 'text-muted-foreground')}>{note}</span>}
    </NavLink>
  );
}
