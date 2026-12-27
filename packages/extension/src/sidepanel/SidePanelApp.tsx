import { useEffect, useState, type FormEvent } from 'react';
import { isActiveStatus, isWaitingStatus, statusLabel, type RequestRecord } from '@nudge/shared';
import { API_URL, DASHBOARD_URL } from '../address';
import { Blocks } from '../ui/Blocks';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { AnswerBox } from './AnswerBox';
import { FileDiff } from './FileDiff';
import { NoRun } from './NoRun';
import { RunTime } from './RunTime';
import { StepRow } from './StepRow';

type Status = RequestRecord['status'];
interface ActiveRun {
  requestId: string;
  runId: string;
}

const toneOf = (status: Status): string => {
  if (isActiveStatus(status) || isWaitingStatus(status) || status === 'awaiting_approval') return 'active';
  if (status === 'pr_open') return 'review';
  if (status === 'merged') return 'good';
  return status === 'failed' ? 'bad' : '';
};

async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null);
  if (!res) throw new Error("Can't reach the Nudge API.");
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Try again.');
  return data as T;
}

/** Follows the newest run sent from this browser. */
export function SidePanelApp() {
  const [run, setRun] = useState<ActiveRun | null | 'loading'>('loading');
  const [request, setRequest] = useState<RequestRecord | null>(null);
  const [followup, setFollowup] = useState('');
  const [doing, setDoing] = useState<'' | 'answer' | 'followup' | 'discard'>('');
  const [problem, setProblem] = useState('');

  // Another request can be sent while the panel is open: always show the newest.
  useEffect(() => {
    chrome.storage.local.get('activeRun', (data) => setRun((data.activeRun as ActiveRun | undefined) ?? null));
    const onChange = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.activeRun) setRun((changes.activeRun.newValue as ActiveRun | undefined) ?? null);
    };
    chrome.storage.local.onChanged.addListener(onChange);
    return () => chrome.storage.local.onChanged.removeListener(onChange);
  }, []);

  const requestId = run === 'loading' || !run ? null : run.requestId;

  // The API sends the request now, and again whenever it's different.
  useEffect(() => {
    if (!requestId) return;
    setProblem('');
    const live = new EventSource(`${API_URL}/v1/requests/${requestId}/stream`, { withCredentials: true });
    live.addEventListener('request', (e) => setRequest(JSON.parse((e as MessageEvent).data) as RequestRecord));
    live.onerror = () => {
      if (live.readyState !== EventSource.CLOSED) return; // it reconnects by itself
      // An ordinary call says why it was refused.
      call(`/v1/requests/${requestId}`).catch((err: Error) => setProblem(err.message));
    };
    return () => live.close();
  }, [requestId]);

  const tooBig = request?.status === 'needs_human';
  useEffect(() => {
    if (tooBig) chrome.storage.local.set({ lastNeedsHuman: request });
  }, [tooBig]);

  const latest = request?.runs[request.runs.length - 1];

  const act = async (name: 'answer' | 'followup' | 'discard', action: () => Promise<void>) => {
    setDoing(name);
    setProblem('');
    try {
      await action();
      if (requestId) setRequest(await call<RequestRecord>(`/v1/requests/${requestId}`));
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setDoing('');
    }
  };

  const sendFollowup = (e: FormEvent) => {
    e.preventDefault();
    if (!request || !followup.trim()) return;
    void act('followup', async () => {
      const next = await call<ActiveRun>(`/v1/requests/${request.id}/followups`, { text: followup.trim() });
      setFollowup('');
      await chrome.storage.local.set({ activeRun: next });
    });
  };

  const answer = (text: string) =>
    act('answer', async () => {
      if (latest?.question) await call(`/v1/runs/${latest.id}/answer`, { questionId: latest.question.id, text });
    });

  const discard = () =>
    act('discard', async () => {
      if (latest) await call(`/v1/runs/${latest.id}/cancel`, {});
    });

  if (run === 'loading' || (run && !request && !problem)) {
    return (
      <main className="run">
        <header className="bar">
          <Logo />
        </header>
        <p role="status" className="loading">
          <Blocks count={12} />
          loading your run
        </p>
      </main>
    );
  }
  if (!run || !request) return <NoRun problem={problem} />;

  const { status } = request;
  const steps = latest?.steps ?? [];
  const question = latest?.question;
  const waiting = isWaitingStatus(status);
  const unapproved = status === 'awaiting_approval';
  const active = isActiveStatus(status) || waiting || unapproved;
  const hasPr = status === 'pr_open' || status === 'merged';
  return (
    <main className="run">
      <header className="bar">
        <Logo />
        <span className="mono">
          run {request.number} · {request.repoId}
        </span>
      </header>

      <section className="run-head">
        <div>
          <span role="status" className={`status ${toneOf(status)}`}>
            {statusLabel(status)}
          </span>
          <h2>
            {request.notes.length} {request.notes.length === 1 ? 'note' : 'notes'} on {request.pagePath}
          </h2>
        </div>
        <RunTime run={latest} />
      </section>

      {question && <AnswerBox key={question.id} question={question} busy={doing === 'answer'} onAnswer={answer} />}

      <section className="steps" aria-label="Steps">
        {steps.length === 0 ? (
          <p role="status" className="step muted">
            <Blocks count={6} />
            <span>{unapproved ? 'Waiting for a Reviewer or Admin to approve this' : 'Waiting for the agent to start'}</span>
          </p>
        ) : (
          steps.map((step) => <StepRow key={step.key} step={step} />)
        )}
      </section>

      {latest?.diffFiles.map((file) => (
        <FileDiff key={file.path} file={file} />
      ))}
      {latest?.summary && <p className="muted pad">{latest.summary}</p>}
      {latest?.error && <p className="muted pad">{latest.error}</p>}

      <footer className="run-foot">
        {problem && (
          <p role="alert" className="alert">
            {problem}
          </p>
        )}
        {!waiting && <form onSubmit={sendFollowup} className="stack" style={{ gap: 8 }}>
          <label htmlFor="followup" className="mono">
            follow up
          </label>
          <span className="row">
            <input
              id="followup"
              className="input"
              value={followup}
              onChange={(e) => setFollowup(e.target.value)}
              placeholder="e.g. a bit more space between the buttons"
            />
            {(followup.trim() || doing === 'followup') && (
              <Button type="submit" busy={doing === 'followup'}>
                Send
              </Button>
            )}
          </span>
        </form>}
        <div className="row" style={{ gap: 16 }}>
          <Button main onClick={() => window.open(`${DASHBOARD_URL}/requests/${request.id}`, '_blank')}>
            {hasPr ? 'Open pull request' : 'Open request'}
          </Button>
          <button type="button" className="link" onClick={() => window.open(request.previewUrl || request.pageUrl, '_blank')}>
            Preview
          </button>
          {active && (
            <button type="button" className="link danger" onClick={discard} disabled={doing !== ''}>
              {doing === 'discard' ? 'Discarding…' : 'Discard'}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
