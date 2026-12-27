import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isActiveStatus, isWaitingStatus } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Blocks } from './Blocks';
import { ApprovalPanel } from './ApprovalPanel';
import { AgentWork } from './AgentWork';
import { BeforeAfterPreview } from './BeforeAfterPreview';
import { ChangedFile } from './ChangedFile';
import { ChecksPanel } from './ChecksPanel';
import { NotesPanel } from './NotesPanel';
import { QuestionPanel } from './QuestionPanel';
import { RequestDetailSkeleton } from './RequestDetailSkeleton';
import { RequestHistory } from './RequestHistory';
import { RunPanel } from './RunPanel';
import { StatusPill } from './StatusPill';
import { api } from '../api';
import { useSession } from '../session';
import { requestHistory } from '@/lib/history';
import { useRequest } from '@/lib/use-request';

export function RequestDetail({ id }: { id: string }) {
  const { canReview } = useSession();
  const { request: req, log, missing, reload } = useRequest(id);
  const [doing, setDoing] = useState(''); // the button that's waiting for the server
  const [error, setError] = useState('');

  if (missing) {
    return (
      <p role="alert" className="py-12 text-center text-sm text-muted-foreground">
        This request doesn&apos;t exist, or belongs to another organization.{' '}
        <Link to="/" className="text-link">
          All requests
        </Link>
      </p>
    );
  }

  if (!req) {
    return <RequestDetailSkeleton />;
  }

  const latestRun = req.runs[req.runs.length - 1];
  const files = latestRun?.diffFiles ?? [];
  const additions = files.reduce((s, f) => s + f.additions, 0);
  const deletions = files.reduce((s, f) => s + f.deletions, 0);

  const busy = doing !== '';
  const running = isActiveStatus(req.status) && Boolean(latestRun?.startedAt);
  const waiting = isWaitingStatus(req.status);
  const unapproved = req.status === 'awaiting_approval';
  const finished = req.status === 'merged' || req.status === 'closed';
  const visualCheck = latestRun?.checks.find((c) => c.id === 'visual');

  /** Resolves to whether it worked. */
  const act = async (name: string, action: () => Promise<unknown>): Promise<boolean> => {
    setDoing(name);
    setError('');
    try {
      await action();
      await reload();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setDoing('');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="flex min-w-0 flex-[1_1_640px] flex-col gap-3.5">
          <p className="flex flex-wrap items-center gap-2.5 font-mono text-[13px] text-muted-foreground">
            <Link to="/" className="text-link">
              Requests
            </Link>
            <span>/</span>
            <span>#{req.number}</span>
            <StatusPill status={req.status} boxed />
          </p>
          <h1 title={req.title} className="truncate font-display text-5xl font-black leading-[1.2] max-md:text-[34px]">
            {req.title}
          </h1>
          <p className="break-words font-mono text-[13px] text-muted-foreground">
            <Link to={`/repos/${req.repoId}/requests`} className="text-link">
              {req.repoId}
            </Link>
            {' · '}
            {[req.createdBy, req.pagePath, req.branch].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px]">
          {(running || waiting) && latestRun ? (
            <Button
              variant="destructive-outline"
              size="sm"
              onClick={() => act('cancel', () => api.cancelRun(latestRun.id))}
              busy={doing === 'cancel'}
              disabled={busy}
            >
              Cancel run
            </Button>
          ) : (
            !finished &&
            !unapproved && (
              <button type="button" className="text-link" onClick={() => act('rerun', () => api.rerunRequest(req.id))} disabled={busy}>
                {doing === 'rerun' && <Blocks className="mr-2" />}
                {latestRun?.startedAt ? 'Re-run' : 'Start run'}
              </button>
            )
          )}
          {req.previewUrl && (
            <a href={req.previewUrl} target="_blank" rel="noreferrer" className="text-link">
              Open preview
            </a>
          )}
          {req.status === 'pr_open' && canReview && (
            <button type="button" className="text-link" onClick={() => act('merge', () => api.mergeRequest(req.id))} disabled={busy}>
              {doing === 'merge' && <Blocks className="mr-2" />}
              Mark merged
            </button>
          )}
          {req.prUrl && (
            <Button className="shadow-press" asChild>
              <a href={req.prUrl} target="_blank" rel="noreferrer">
                View pull request #{req.prNumber}
              </a>
            </Button>
          )}
        </div>
      </div>

      {(error || latestRun?.error) && (
        <p role="alert" className="border border-destructive-line bg-destructive-tint px-3.5 py-2.5 text-sm text-destructive">
          {error || latestRun?.error}
        </p>
      )}

      {unapproved && latestRun && (
        <ApprovalPanel
          run={latestRun}
          canApprove={canReview}
          doing={doing}
          onApprove={() => act('approve', () => api.approveRun(latestRun.id))}
          onDecline={() => act('cancel', () => api.cancelRun(latestRun.id))}
        />
      )}

      {latestRun?.question && (
        <QuestionPanel
          key={latestRun.question.id}
          question={latestRun.question}
          busy={doing === 'answer'}
          onAnswer={(text) => act('answer', () => api.answerRun(latestRun.id, latestRun.question!.id, text))}
        />
      )}

      {req.triage?.verdict === 'needs_human' && (
        <section className="border border-marker-line bg-marker-tint p-[18px]">
          <h2 className="text-lg font-medium text-marker">This is bigger than a nudge</h2>
          <p className="mt-1 text-[15px]">{req.triage.reason}</p>
          {req.triage.reasons && (
            <ul className="mt-2.5 list-disc pl-5 text-sm">
              {req.triage.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          <NotesPanel
            request={req}
            running={running || waiting}
            busy={doing === 'followup'}
            onFollowup={finished ? undefined : (text) => act('followup', () => api.addFollowup(req.id, text))}
          />

          {visualCheck && (
            <Card>
              <CardHeader>
                <CardTitle>Before and after</CardTitle>
                <span>
                  {req.viewport?.width ?? 1440} × {req.viewport?.height ?? 900}
                </span>
              </CardHeader>
              <BeforeAfterPreview />
              <p className="border-t border-line-soft px-[18px] py-3 font-mono text-xs text-muted-foreground">
                Illustration, not a real screenshot yet.{' '}
                <span className={visualCheck.status === 'passed' ? 'text-success' : 'text-destructive'}>
                  Visual check: {visualCheck.detail ?? visualCheck.status}
                </span>
              </p>
            </Card>
          )}

          <section className="border border-border" aria-label="Changes">
            <h2 className="flex justify-between gap-3 border-b border-line-soft px-3.5 py-2.5 font-mono text-[13px] font-normal text-muted-foreground">
              <span>
                {files.length} {files.length === 1 ? 'file' : 'files'} changed
              </span>
              <span>
                <span className="text-success">+{additions}</span>{' '}
                <span className="text-destructive">−{deletions}</span>
              </span>
            </h2>
            {files.length ? (
              <ul>
                {files.map((file) => (
                  <ChangedFile key={file.path} file={file} />
                ))}
              </ul>
            ) : (
              <p className="px-3.5 py-4 text-sm text-muted-foreground">No code changes yet.</p>
            )}
          </section>

          {latestRun?.provider === 'custom' && <AgentWork log={log?.runId === latestRun.id ? log : null} live={running} />}
        </div>

        <div className="flex flex-col gap-6">
          <RunPanel request={req} />
          <ChecksPanel checks={latestRun?.checks ?? []} />
          <Card>
            <CardHeader>
              <CardTitle>History</CardTitle>
            </CardHeader>
            <CardContent className="pt-1.5">
              <RequestHistory items={requestHistory(req)} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
