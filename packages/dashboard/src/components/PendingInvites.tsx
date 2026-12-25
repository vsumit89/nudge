import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { useSession } from '../session';

export function PendingInvites({ className }: { className?: string }) {
  const { me } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const join = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await api.acceptInvite(id);
      window.location.assign('/'); // everything on screen belongs to the old org
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {me.invites.map((invite) => (
        <li key={invite.id} className="flex items-center gap-3 text-sm">
          <span className="flex-1">
            <span className="font-semibold">{invite.orgName}</span>
            <span className="block text-xs text-muted-foreground">
              {invite.invitedBy ? `From ${invite.invitedBy}, as ` : 'As '}
              {invite.role}
            </span>
          </span>
          <Button size="sm" disabled={busy} onClick={() => join(invite.id)}>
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
