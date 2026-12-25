import { NavLink } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';
import { UserMenu } from './UserMenu';

interface TopNavProps {
  repos: RepoRecord[];
  activeRepoId: string;
  onRepoChange: (repoId: string) => void;
  showExtensionCta?: boolean;
  onOpenExtensionGuide?: () => void;
}

export function TopNav({
  repos,
  activeRepoId,
  onRepoChange,
  showExtensionCta = true,
  onOpenExtensionGuide,
}: TopNavProps) {
  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-md px-3.5 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.97]',
      isActive
        ? 'bg-surface-nav text-foreground'
        : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
    );

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-border-subtle bg-card px-8 py-3 max-md:px-4">
      <NavLink
        to="/"
        className="mr-5 text-foreground"
      >
        <Logo />
      </NavLink>

      <nav className="flex items-center gap-1" aria-label="Primary">
        <NavLink to="/" end className={navClass}>
          Requests
        </NavLink>
        <NavLink to="/repos" className={navClass}>
          Repos
        </NavLink>
        <NavLink to="/rules" className={navClass}>
          Rules
        </NavLink>
        <NavLink to="/settings" className={navClass}>
          Settings
        </NavLink>
      </nav>

      <div className="ml-auto flex items-center gap-2.5">
        {repos.length > 0 && (
          <Select value={activeRepoId} onValueChange={onRepoChange}>
            <SelectTrigger
              aria-label="Active repository"
              className="h-[38px] w-auto min-w-[140px] rounded-md font-mono text-[13px]"
            >
              <SelectValue placeholder="Select repo" />
            </SelectTrigger>
            <SelectContent>
              {repos.map((r) => (
                <SelectItem key={r.id} value={r.id} className="font-mono text-[13px]">
                  {r.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {showExtensionCta && (
          <Button size="sm" onClick={onOpenExtensionGuide}>
            Get the extension
          </Button>
        )}
        <UserMenu />
      </div>
    </header>
  );
}
