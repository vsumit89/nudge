import { useEffect, useState } from 'react';
import type { MembersResponse } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '../api';
import { useSession } from '../session';
import { Avatar } from './Avatar';
import { Loading } from './Loading';
import { InviteForm } from './InviteForm';
import { RoleSelect } from './RoleSelect';

export function MembersCard() {
  const { me, isAdmin, refresh } = useSession();
  const [data, setData] = useState<MembersResponse | null>(null);
  const [error, setError] = useState('');

  const load = () =>
    api
      .getMembers()
      .then(setData)
      .catch((err: Error) => setError(err.message));

  useEffect(() => {
    void load();
  }, []);

  const act = async (action: () => Promise<unknown>) => {
    setError('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    }
    await Promise.all([load(), refresh()]); // refresh: you may have changed your own role
  };

  const remove = (id: string, name: string) => {
    if (window.confirm(`Remove ${name} from ${me.org?.name}?`)) void act(() => api.removeMember(id));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members</CardTitle>
      </CardHeader>
      {(isAdmin || error) && (
        <div className="flex flex-col gap-3 border-b border-line-soft px-[18px] py-4">
          {isAdmin && <InviteForm onInvited={() => void load()} />}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      <div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Requests</TableHead>
              {isAdmin && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.members.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} url={m.avatarUrl} />
                    <div>
                      <div className="font-medium">
                        {m.name}
                        {m.id === me.user.id && <span className="text-muted-foreground"> (you)</span>}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">{m.email}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {isAdmin ? (
                    <RoleSelect
                      label={`Role for ${m.name}`}
                      value={m.role}
                      onChange={(role) => void act(() => api.updateMember(m.id, role))}
                    />
                  ) : (
                    m.role
                  )}
                </TableCell>
                <TableCell className="text-right font-mono text-muted-foreground">{m.requestsCount}</TableCell>
                {isAdmin && (
                  <TableCell className="text-right">
                    {m.id !== me.user.id && (
                      <Button variant="ghost" size="xs" onClick={() => remove(m.id, m.name)}>
                        Remove
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
            {data?.invites.map((invite) => (
              <TableRow key={invite.id}>
                <TableCell>
                  <div className="font-medium">{invite.email}</div>
                  <div className="text-xs text-muted-foreground">Invited, hasn&apos;t signed in yet</div>
                </TableCell>
                <TableCell className="text-muted-foreground">{invite.role}</TableCell>
                <TableCell />
                {isAdmin && (
                  <TableCell className="text-right">
                    <Button variant="ghost" size="xs" onClick={() => void act(() => api.cancelInvite(invite.id))}>
                      Cancel
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!data && !error && <Loading label="loading members" className="py-10" />}
        <p className="border-t border-line-soft px-[18px] py-3 text-[13px] leading-relaxed text-muted-foreground">
          Requesters send notes. Reviewers approve runs and PRs. Admins change rules, repos and members. We don&apos;t
          send invite emails yet: ask people to sign in with Google using the invited address.
        </p>
      </div>
    </Card>
  );
}
