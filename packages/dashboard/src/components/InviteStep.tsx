import { useState } from 'react';
import { Check } from 'lucide-react';
import type { PendingInvite } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { InviteForm } from './InviteForm';

export function InviteStep({ onDone }: { onDone: () => void }) {
  const [added, setAdded] = useState<PendingInvite[]>([]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-4xl font-black leading-none">Add your team</h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
          We don&apos;t send emails yet. Ask them to sign in with Google using this address, and
          they&apos;ll see your invite.
        </p>
      </div>
      <InviteForm
        onInvited={(invite) => setAdded((list) => [...list.filter((i) => i.id !== invite.id), invite])}
      />
      {added.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {added.map((invite) => (
            <li key={invite.id} className="flex animate-card-in items-center gap-2">
              <Check className="h-4 w-4 flex-none text-success" aria-hidden="true" />
              <span className="flex-1 truncate">{invite.email}</span>
              <span className="font-mono text-xs text-muted-foreground">{invite.role}</span>
            </li>
          ))}
        </ul>
      )}
      <Button onClick={onDone} variant={added.length ? 'default' : 'outline'}>
        {added.length ? 'Go to the board' : 'Skip for now'}
      </Button>
    </div>
  );
}
