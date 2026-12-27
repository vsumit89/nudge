import { Github } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSession } from '../session';

/** What a new organization sees instead of an empty board. */
export function NoReposPrompt() {
  const { isAdmin } = useSession();
  return (
    <section className="panel flex animate-card-in flex-col items-center gap-4 px-6 py-14 text-center">
      <span className="font-display text-5xl font-black leading-none text-faint" aria-hidden="true">
        0 repos
      </span>
      <h2 className="text-xl font-medium">No repos connected yet</h2>
      <p className="max-w-[420px] text-[15px] text-muted-foreground">
        {isAdmin
          ? 'Connect a repo and its staging URL. Requests sent from the extension will show up here.'
          : 'Ask an Admin to connect a repo. Requests sent from the extension will show up here.'}
      </p>
      {isAdmin && (
        <Button className="mt-1" asChild>
          <Link to="/repos?connect=1">
            <Github className="h-4 w-4" aria-hidden="true" />
            Connect a repo
          </Link>
        </Button>
      )}
    </section>
  );
}
