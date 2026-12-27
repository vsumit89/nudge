import type { RunRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';

/** A run a Requester asked for. Nothing starts, and nothing is spent, until someone who may says yes. */
export function ApprovalPanel({
  run,
  canApprove,
  doing,
  onApprove,
  onDecline,
}: {
  run: RunRecord;
  canApprove: boolean;
  /** The button that's waiting for the server. */
  doing: string;
  onApprove: () => void;
  onDecline: () => void;
}) {
  return (
    <section
      aria-labelledby="approval"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border border-marker-line bg-marker-tint p-[18px]"
    >
      <div className="flex flex-col gap-1">
        <h2 id="approval" className="text-lg font-medium text-marker">
          {canApprove ? `${run.triggeredBy ?? 'Someone'} is asking to start this` : 'Waiting for approval'}
        </h2>
        <p className="text-[15px]">
          {canApprove
            ? 'Read the notes below. The agent starts when you approve.'
            : 'A Reviewer or Admin has to approve this before the agent starts. You can still add to your notes.'}
        </p>
      </div>
      {canApprove && (
        <div className="flex gap-3">
          <Button variant="destructive-outline" size="sm" busy={doing === 'cancel'} disabled={doing !== ''} onClick={onDecline}>
            Decline
          </Button>
          <Button size="sm" busy={doing === 'approve'} disabled={doing !== ''} onClick={onApprove}>
            Approve and start
          </Button>
        </div>
      )}
    </section>
  );
}
