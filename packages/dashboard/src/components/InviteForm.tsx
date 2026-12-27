import { useState } from 'react';
import type { MemberRole, PendingInvite } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '../api';
import { RoleSelect } from './RoleSelect';

export function InviteForm({ onInvited }: { onInvited: (invite: PendingInvite) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('Requester');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onInvited(await api.inviteMember({ email: email.trim(), role }));
      setEmail('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Input
          type="email"
          aria-label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="teammate@company.com"
          className="min-w-[180px] flex-1"
          required
        />
        <RoleSelect value={role} onChange={setRole} label="Role for the new member" />
        <Button type="submit" variant="inverse" size="sm" className="h-10" busy={busy}>
          Add
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
