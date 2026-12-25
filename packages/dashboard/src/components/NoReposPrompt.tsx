import { Github } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSession } from '../session';

/** What a new organization sees instead of an empty board. */
export function NoReposPrompt() {
  const { isAdmin } = useSession();
  return (
    <Card className="flex animate-card-in flex-col items-center gap-3 px-6 py-14 text-center">
      <h2 className="font-display text-xl font-bold tracking-tight">No repos connected yet</h2>
      <p className="max-w-[420px] text-sm text-muted-foreground">
        {isAdmin
          ? 'Connect a repo and its staging URL. Requests sent from the extension will show up here.'
          : 'Ask an Admin to connect a repo. Requests sent from the extension will show up here.'}
      </p>
      {isAdmin && (
        <Button variant="dark" size="sm" asChild>
          <Link to="/repos?connect=1">
            <Github className="h-4 w-4" aria-hidden="true" />
            Connect a repo
          </Link>
        </Button>
      )}
    </Card>
  );
}
