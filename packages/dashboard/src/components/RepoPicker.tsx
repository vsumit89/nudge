import { useState } from 'react';
import { Check, Lock, RefreshCw, Search } from 'lucide-react';
import type { CodeHostAccount } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface PickedRepo {
  name: string;
  connectionId: string;
}

/** A searchable list of the repos someone can connect. */
export function RepoPicker({
  accounts,
  value,
  onChange,
  refreshHref,
}: {
  accounts: CodeHostAccount[];
  value: PickedRepo | null;
  onChange: (repo: PickedRepo) => void;
  /** Asks the code host again; a quick trip there and back. */
  refreshHref: string;
}) {
  const [query, setQuery] = useState('');
  const repos = accounts
    .flatMap((a) => a.repos.map((r) => ({ ...r, connectionId: a.connectionId })))
    .filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repos"
            aria-label="Search repos"
            className="pl-9"
          />
        </div>
        <Button variant="outline" size="sm" className="group h-auto" asChild>
          <a href={refreshHref}>
            <RefreshCw className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90 motion-reduce:transform-none" aria-hidden="true" />
            Refresh
          </a>
        </Button>
      </div>
      <div role="radiogroup" aria-label="Repository" className="mt-2 max-h-[228px] overflow-y-auto rounded-md border border-border-subtle">
        {repos.map((repo) => {
          const selected = value?.name === repo.name;
          return (
            <label
              key={repo.name}
              className={cn(
                'flex h-[38px] items-center gap-2 border-b border-border-row px-3 text-sm transition-colors last:border-b-0 focus-within:bg-surface-hover',
                repo.connected ? 'text-muted-foreground' : 'cursor-pointer hover:bg-surface-hover',
                selected && 'bg-primary-tint text-primary-dark hover:bg-primary-tint focus-within:bg-primary-tint'
              )}
            >
              <input
                type="radio"
                name="repo"
                className="sr-only"
                checked={selected}
                disabled={repo.connected}
                onChange={() => onChange({ name: repo.name, connectionId: repo.connectionId })}
              />
              <span className="min-w-0 truncate font-mono text-[13px]">{repo.name}</span>
              {repo.private && <Lock className="h-3 w-3 flex-none text-muted-foreground" aria-label="Private" />}
              <span className="ml-auto flex-none text-xs">
                {repo.connected ? 'Connected' : selected && <Check className="h-4 w-4 animate-card-in" aria-hidden="true" />}
              </span>
            </label>
          );
        })}
        {repos.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {query ? 'No repo matches that.' : 'No repos you can push to.'}
          </p>
        )}
      </div>
    </div>
  );
}
