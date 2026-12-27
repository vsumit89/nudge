import { NavLink, useMatch } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';
import { UserMenu } from './UserMenu';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'py-1 underline decoration-2 underline-offset-[6px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'text-foreground decoration-violet-text'
      : 'text-muted-foreground decoration-transparent hover:text-foreground hover:decoration-input'
  );

export function TopNav({ onOpenExtensionGuide }: { onOpenExtensionGuide: () => void }) {
  const onRequest = useMatch('/requests/:id') !== null;
  return (
    <header className="sticky top-0 z-20 border-b border-line-soft bg-background">
      <div className="mx-auto flex min-h-[60px] max-w-page flex-wrap items-center gap-x-8 gap-y-2 px-8 py-2.5 max-md:px-4">
        <NavLink to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </NavLink>

        <nav
          className="flex items-center gap-6 font-mono text-sm max-md:order-last max-md:w-full max-md:gap-4 max-md:text-[13px]"
          aria-label="Primary"
        >
          <NavLink to="/" end className={({ isActive }) => navClass({ isActive: isActive || onRequest })}>
            Requests
          </NavLink>
          <NavLink to="/repos" className={navClass}>
            Repos
          </NavLink>
          <NavLink to="/settings" className={navClass}>
            Settings
          </NavLink>
        </nav>

        <div className="ml-auto flex items-center gap-4">
          <Button size="sm" onClick={onOpenExtensionGuide} className="max-lg:hidden">
            Get the extension
          </Button>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
