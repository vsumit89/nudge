import { useEffect, useState } from 'react';
import { isActiveStatus, type RequestRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BeforeAfterPreview } from './BeforeAfterPreview';
import { DiffBlock } from './DiffBlock';
import { RequestHistory } from './RequestHistory';
import { StatusPill } from './StatusPill';
import { api, ApiError, formatDuration } from '../api';
import { useSession } from '../session';
import { requestHistory } from '@/lib/history';
import { cn } from '@/lib/utils';

export function RequestDetail({ id }: { id: string }) {
  const { canReview } = useSession();
  const [req, setReq] = useState<RequestRecord | null>(null);
  const [followup, setFollowup] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);

  const load = () =>
    api
      .getRequest(id)
      .then(setReq)
      .catch((err: Error) => {
        if (err instanceof ApiError && err.status === 404) setMissing(true);
      });

  useEffect(() => {
    setReq(null);
    setMissing(false);
    setError('');
    let active = true;
    const refresh = () =>
      api
        .getRequest(id)
        .then((next) => active && setReq(next))
        .catch((err: Error) => {
          if (active && err instanceof ApiError && err.status === 404) setMissing(true);
        });
    refresh();
    const timer = setInterval(refresh, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id]);

  if (missing) {
    return (
      <p role="alert" className="py-12 text-center text-sm text-muted-foreground">
        This request doesn&apos;t exist, or belongs to another organization.
      </p>
    );
  }

  if (!req) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Loading request…</p>;
  }

  const latestRun = req.runs[req.runs.length - 1];
  const additions = latestRun?.diffFiles.reduce((s, f) => s + f.additions, 0) ?? 0;
  const deletions = latestRun?.diffFiles.reduce((s, f) => s + f.deletions, 0) ?? 0;

  const running = isActiveStatus(req.status) && Boolean(latestRun?.startedAt);
  const finished = req.status === 'merged' || req.status === 'closed';
  const visualCheck = latestRun?.checks.find((c) => c.id === 'visual');

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleFollowup = (e: React.FormEvent) => {
    e.preventDefault();
    const text = followup.trim();
    if (!text) return;
    void act(async () => {
      await api.addFollowup(req.id, text);
      setFollowup('');
    });
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight max-md:text-2xl">
            {req.title}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[13px] text-muted-foreground">
            <StatusPill status={req.status} elapsedSec={latestRun?.elapsedSec} />
            <span>From {req.createdBy}</span>
            <span className="font-mono">{req.pagePath}</span>
            {req.branch && <span className="font-mono">{req.branch}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {running && latestRun ? (
            <Button
              variant="destructive-outline"
              size="sm"
              onClick={() => act(() => api.cancelRun(latestRun.id))}
              disabled={busy}
            >
              Cancel run
            </Button>
          ) : (
            !finished && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => act(() => api.rerunRequest(req.id))}
                disabled={busy}
              >
                {latestRun?.startedAt ? 'Re-run' : 'Start run'}
              </Button>
            )
          )}
          {req.previewUrl && (
            <Button variant="outline" size="sm" asChild>
              <a href={req.previewUrl} target="_blank" rel="noreferrer">
                Open preview
              </a>
            </Button>
          )}
          {req.status === 'pr_open' && canReview && (
            <Button variant="outline" size="sm" onClick={() => act(() => api.mergeRequest(req.id))} disabled={busy}>
              Mark merged
            </Button>
          )}
          {req.prUrl && (
            <Button size="sm" asChild>
              <a href={req.prUrl} target="_blank" rel="noreferrer">
                View pull request
              </a>
            </Button>
          )}
        </div>
      </div>

      {(error || latestRun?.error) && (
        <p role="alert" className="mb-5 rounded-md bg-destructive-tint px-3.5 py-2.5 text-[13px] text-destructive">
          {error || latestRun?.error}
        </p>
      )}

      {req.triage?.verdict === 'needs_human' && (
        <Card className="mb-5 border-marker-border/40 bg-marker-bg-soft">
          <CardContent className="pt-5">
            <div className="font-display text-lg font-bold">This is bigger than a nudge</div>
            <p className="mt-1 text-sm text-muted-foreground">{req.triage.reason}</p>
            {req.triage.reasons && (
              <ul className="mt-2.5 list-disc pl-5 text-sm text-foreground">
                {req.triage.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Notes</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3.5">
              {req.notes.map((n) => (
                <div key={n.id} className="flex items-start gap-3">
                  <span
                    className={cn(
                      'mt-0.5 inline-flex h-[26px] w-[26px] flex-none items-center justify-center rounded-pin text-xs font-semibold',
                      n.kind === 'box'
                        ? 'bg-marker text-ink'
                        : 'bg-primary text-primary-foreground'
                    )}
                  >
                    {n.position}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm">{n.text}</div>
                    <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {n.tag || n.kind} · {n.source || req.pagePath}
                    </div>
                  </div>
                </div>
              ))}

              {!finished && (
                <form onSubmit={handleFollowup} className="mt-2 flex gap-2 border-t border-border-row pt-3.5">
                  <Input
                    value={followup}
                    onChange={(e) => setFollowup(e.target.value)}
                    aria-label="Follow-up note"
                    placeholder={running ? 'You can follow up when this run finishes' : 'Send a follow-up note on this same branch…'}
                    disabled={running}
                    className="rounded-md"
                  />
                  <Button type="submit" variant="dark" size="sm" disabled={busy || !followup.trim()}>
                    Follow up
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {visualCheck && (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-[16px]">Before and after</CardTitle>
                <span className="font-mono text-xs text-muted-foreground">
                  {req.viewport?.width ?? 1440} × {req.viewport?.height ?? 900} · Chromium
                </span>
              </CardHeader>
              <CardContent>
                <BeforeAfterPreview />
                <p className="mt-3 text-xs text-muted-foreground">
                  Illustration, not a real screenshot yet. Visual check: {visualCheck.detail ?? visualCheck.status}.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-[16px]">Changes</CardTitle>
              <span className="font-mono text-xs text-muted-foreground">
                {latestRun?.diffFiles.length ?? 0} files ·{' '}
                <span className="text-success">+{additions}</span>{' '}
                <span className="text-destructive">−{deletions}</span>
              </span>
            </CardHeader>
            <CardContent>
              <DiffBlock files={latestRun?.diffFiles ?? []} />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">History</CardTitle>
            </CardHeader>
            <CardContent>
              <RequestHistory items={requestHistory(req)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Run</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-muted-foreground">Time</div>
                <div className="font-display text-2xl font-bold">
                  {formatDuration(latestRun?.elapsedSec ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Runs</div>
                <div className="font-display text-2xl font-bold">
                  {req.runs.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Tokens</div>
                <div className="font-display text-2xl font-bold">
                  {latestRun?.tokensIn
                    ? `${Math.round((latestRun.tokensIn + latestRun.tokensOut) / 1000)}k`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Cost</div>
                <div className="font-display text-2xl font-bold">
                  {latestRun?.costUsd ? `$${latestRun.costUsd.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="col-span-2 border-t border-border-row pt-3 text-xs text-muted-foreground">
                Worker:{' '}
                <span className="font-mono text-foreground">{latestRun?.provider ?? 'simulated'}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Run steps</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {(latestRun?.steps ?? []).length === 0 ? (
                <div className="text-sm text-muted-foreground">Waiting for worker…</div>
              ) : (
                latestRun?.steps.map((step) => (
                  <div key={step.key} className="flex items-start gap-2.5 text-[13px]">
                    <span
                      className={cn(
                        'mt-1 h-3 w-3 flex-none rounded-full border-2',
                        step.status === 'done' && 'border-primary bg-primary',
                        step.status === 'active' && 'border-ink bg-marker',
                        step.status === 'failed' && 'border-destructive bg-destructive',
                        step.status === 'waiting' && 'border-line bg-transparent'
                      )}
                    />
                    <span className="flex-1">{step.label}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {step.elapsedSec !== undefined ? formatDuration(step.elapsedSec) : ''}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Checks</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 text-[13px]">
              {(latestRun?.checks ?? []).length === 0 ? (
                <div className="text-muted-foreground">Checks run after the agent edits files.</div>
              ) : (
                latestRun?.checks.map((chk) => (
                  <div key={chk.id} className="flex items-center justify-between gap-3">
                    <span>{chk.label}</span>
                    <span
                      className={cn(
                        'font-medium text-right',
                        chk.status === 'passed' && 'text-success',
                        chk.status === 'failed' && 'text-destructive',
                        chk.status === 'running' && 'text-marker-text'
                      )}
                    >
                      {chk.detail || (chk.status === 'passed' ? 'Passed' : chk.status)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
