import { useState } from 'react';
import type { RequestRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** What people asked for, and a box to ask for more on the same branch. */
export function NotesPanel({
  request,
  running,
  busy,
  onFollowup,
}: {
  request: RequestRecord;
  running: boolean;
  busy: boolean;
  /** Left out once the request is finished. Resolves to whether it was sent. */
  onFollowup?: (text: string) => Promise<boolean>;
}) {
  const [followup, setFollowup] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = followup.trim();
    if (text && (await onFollowup?.(text))) setFollowup('');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes</CardTitle>
        <span>
          {request.notes.length} from {request.createdBy}
        </span>
      </CardHeader>
      <ol>
        {request.notes.map((n) => (
          <li key={n.id} className="flex gap-3.5 border-b border-line-row px-[18px] py-3.5 last:border-b-0">
            <span
              className={cn(
                'flex h-6 w-6 flex-none items-center justify-center font-mono text-xs',
                n.kind === 'box' ? 'bg-marker text-marker-foreground' : 'bg-primary text-primary-foreground'
              )}
            >
              {n.position}
            </span>
            <span className="min-w-0 break-words text-[15px]">{n.text}</span>
          </li>
        ))}
      </ol>
      {onFollowup && (
        <form onSubmit={submit} className="flex gap-3 border-t border-line-soft px-[18px] py-3.5">
          <Input
            value={followup}
            onChange={(e) => setFollowup(e.target.value)}
            aria-label="Follow-up note"
            placeholder={running ? 'You can follow up when this run finishes' : 'e.g. a bit more space between the buttons'}
            disabled={running}
            className="h-9"
          />
          <Button type="submit" variant="inverse" size="sm" busy={busy} disabled={!followup.trim()}>
            Follow up
          </Button>
        </form>
      )}
    </Card>
  );
}
