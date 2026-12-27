import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { useSession } from '../session';

export function PendingInvites({ className }: { className?: string }) {
  const { me } = useSession();
  const [joining, setJoining] = useState('');
  const [error, setError] = useState('');

  const join = async (id: string) => {
    setJoining(id);
    setError('');
    try {
      await api.acceptInvite(id);
      window.location.assign('/'); // everything on screen belongs to the old org
    } catch (err) {
      setError((err as Error).message);
      setJoining('');
    }
  };

  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {me.invites.map((invite) => (
        <li key={invite.id} className="flex items-center gap-3 text-[15px]">
          <span className="flex-1">
            <span className="font-medium">{invite.orgName}</span>
            <span className="block font-mono text-xs text-muted-foreground">
              {invite.invitedBy ? `From ${invite.invitedBy}, as ` : 'As '}
              {invite.role}
            </span>
          </span>
          <Button size="sm" busy={joining === invite.id} disabled={joining !== ''} onClick={() => join(invite.id)}>
            Join
          </Button>
        </li>
      ))}
      {error && (
        <li role="alert" className="text-sm text-destructive">
          {error}
        </li>
      )}
    </ul>
  );
}
