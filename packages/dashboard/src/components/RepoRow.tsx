import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { SourceStatus } from './SourceStatus';

/** The table's columns. Only the name and what's left stay on a phone. */
export const REPO_COLUMNS =
  'grid w-full grid-cols-[minmax(0,1fr)_96px] items-center gap-3.5 px-[18px] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_72px_96px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_180px_84px_96px]';

export function RepoRow({ repo }: { repo: RepoRecord }) {
  const left = repo.setupSteps.filter((s) => !s.done).length;
  return (
    <li className="border-b border-line-row last:border-b-0">
      <Link
        to={`/repos/${repo.id}/requests`}
        className={cn(
          REPO_COLUMNS,
          'group py-4 font-mono text-[13px] transition-colors duration-150 hover:bg-violet-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
        )}
      >
        <span className="truncate text-[15px]">{repo.id}</span>
        <span className="truncate text-muted-foreground max-md:hidden">{repo.urlPatterns[0] || 'No URL yet'}</span>
        <span className="truncate max-lg:hidden">
          <SourceStatus labels={repo.sourceLabels} />
        </span>
        <span className="text-muted-foreground max-md:hidden">{repo.tokens.length}</span>
        <span className="flex items-center justify-between gap-2">
          <span className={left ? 'text-marker' : 'text-success'}>{left ? `${left} left` : 'Ready'}</span>
          <ChevronRight
            className="h-4 w-4 flex-none text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden="true"
          />
        </span>
      </Link>
    </li>
  );
}
