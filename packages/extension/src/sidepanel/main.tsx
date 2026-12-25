import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { statusLabel, type DiffFile, type RequestRecord, type RunStep } from '@nudge/shared';

const API_BASE = 'http://localhost:4000';

function fmtTime(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function SidePanelApp() {
  const [request, setRequest] = useState<RequestRecord | null>(null);
  const [steps, setSteps] = useState<RunStep[]>([]);
  const [diffFiles, setDiffFiles] = useState<DiffFile[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [status, setStatus] = useState<RequestRecord['status']>('queued');
  const [summary, setSummary] = useState('');
  const [followup, setFollowup] = useState('');
  const [runId, setRunId] = useState<string>('');

  const attachStream = (targetRunId: string) => {
    setRunId(targetRunId);
    const es = new EventSource(`${API_BASE}/v1/runs/${targetRunId}/events`, { withCredentials: true });
    const onMsg = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as { type: string; data: Record<string, unknown> };
        const d = parsed.data;
        if (typeof d.elapsedSec === 'number') setElapsedSec(d.elapsedSec);
        if (typeof d.status === 'string') setStatus(d.status as RequestRecord['status']);
        if (Array.isArray(d.steps)) setSteps(d.steps as RunStep[]);
        if (Array.isArray(d.diffFiles)) setDiffFiles(d.diffFiles as DiffFile[]);
        if (typeof d.summary === 'string') setSummary(d.summary);
        if (parsed.type === 'needs_human') {
          setStatus('needs_human');
          fetch(`${API_BASE}/v1/runs/${targetRunId}`, { credentials: 'include' })
            .then((r) => r.json())
            .then((data) => {
              if (data.request) {
                setRequest(data.request);
                chrome.storage.local.set({ lastNeedsHuman: data.request });
              }
            })
            .catch(() => {});
          es.close();
        }
        if (parsed.type === 'done') {
          setStatus('pr_open');
          fetch(`${API_BASE}/v1/runs/${targetRunId}`, { credentials: 'include' })
            .then((r) => r.json())
            .then((data) => {
              if (data.request) setRequest(data.request);
            })
            .catch(() => {});
          es.close();
        }
      } catch {
        // ignore malformed event
      }
    };
    ['status', 'step_start', 'step_done', 'diff_ready', 'check_result', 'needs_human', 'done', 'cancelled'].forEach(
      (evt) => es.addEventListener(evt, onMsg)
    );
    return () => es.close();
  };

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    chrome.storage.local.get('activeRun', async (data) => {
      const active = data.activeRun as { requestId: string; runId: string } | undefined;
      if (!active) return;
      const res = await fetch(`${API_BASE}/v1/requests/${active.requestId}`, { credentials: 'include' }).catch(() => null);
      if (res?.ok) {
        const req = (await res.json()) as RequestRecord;
        setRequest(req);
        const latest = req.runs[req.runs.length - 1];
        if (latest) {
          setSteps(latest.steps);
          setDiffFiles(latest.diffFiles);
          setElapsedSec(latest.elapsedSec);
          setStatus(latest.status);
          setSummary(latest.summary || '');
        }
      }
      cleanup = attachStream(active.runId);
    });
    return () => cleanup?.();
  }, []);

  const sendFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request || !followup.trim()) return;
    const res = await fetch(`${API_BASE}/v1/requests/${request.id}/followups`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: followup.trim() }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { requestId: string; runId: string };
    setFollowup('');
    await chrome.storage.local.set({ activeRun: data });
    attachStream(data.runId);
  };

  const handleDiscard = async () => {
    if (!runId) return;
    await fetch(`${API_BASE}/v1/runs/${runId}/cancel`, { method: 'POST', credentials: 'include' });
    setStatus('cancelled');
  };

  if (!request) {
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 19 }}>
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 'var(--radius-pin)',
              background: 'var(--color-violet)',
              display: 'inline-block',
            }}
          />
          nudge
        </div>
        <p style={{ color: 'var(--color-stone)', lineHeight: 1.5, margin: 0 }}>
          No active run yet. Press <b>Alt + N</b> on a staging page, add a note or direct token
          edit, and hit <b>Send to agent</b>.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <header
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--color-line)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 18 }}>
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 'var(--radius-pin)',
              background: 'var(--color-violet)',
              display: 'inline-block',
            }}
          />
          nudge
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-stone)', fontFamily: 'var(--font-code)' }}>
          Run {request.number} · {request.repoId}
        </span>
      </header>

      <div
        style={{
          padding: '16px 18px',
          borderBottom: '1px solid var(--color-line)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 10,
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-block',
              fontSize: 12,
              fontWeight: 500,
              padding: '3px 10px',
              borderRadius: 'var(--radius-md)',
              background:
                status === 'pr_open' || status === 'merged'
                  ? 'var(--color-success-tint)'
                  : 'var(--color-violet-tint)',
              color:
                status === 'pr_open' || status === 'merged'
                  ? 'var(--color-success)'
                  : 'var(--color-violet-dark)',
              marginBottom: 6,
            }}
          >
            {statusLabel(status)}
          </span>
          <div style={{ fontSize: 20, fontWeight: 700 }}>
            {request.notes.length} {request.notes.length === 1 ? 'note' : 'notes'} on{' '}
            {request.pagePath}
          </div>
        </div>
        <div
          style={{
            fontSize: 36,
            lineHeight: 1,
            fontWeight: 700,
            color: 'var(--color-violet)',
          }}
        >
          {fmtTime(elapsedSec)}
        </div>
      </div>

      <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        {steps.map((s) => (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                flex: 'none',
                border:
                  s.status === 'active'
                    ? '2px solid var(--color-ink)'
                    : s.status === 'done'
                    ? '2px solid var(--color-violet)'
                    : '2px solid var(--color-line)',
                background:
                  s.status === 'done'
                    ? 'var(--color-violet)'
                    : s.status === 'active'
                    ? 'var(--color-marker)'
                    : 'transparent',
              }}
            />
            <span style={{ flex: 1, color: s.status === 'waiting' ? 'var(--color-stone)' : 'var(--color-ink)' }}>
              {s.label}
            </span>
            <span style={{ fontFamily: 'var(--font-code)', fontSize: 11.5, color: 'var(--color-stone)' }}>
              {s.elapsedSec !== undefined ? fmtTime(s.elapsedSec) : ''}
            </span>
          </div>
        ))}
      </div>

      {diffFiles.length > 0 && (
        <div style={{ padding: '0 18px 16px' }}>
          <div style={{ fontSize: 12, color: 'var(--color-stone)', marginBottom: 8 }}>
            {diffFiles.length} {diffFiles.length === 1 ? 'file' : 'files'} changed
          </div>
          {diffFiles.map((f) => (
            <div
              key={f.path}
              style={{
                border: '1px solid var(--color-line)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
                fontFamily: 'var(--font-code)',
                fontSize: 11.5,
                lineHeight: 1.7,
                marginBottom: 8,
              }}
            >
              <div style={{ background: 'var(--color-paper)', padding: '4px 10px', color: 'var(--color-stone)' }}>
                {f.path}
              </div>
              {f.lines.map((ln, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '1px 10px',
                    background:
                      ln.kind === 'removed' ? 'var(--color-danger-tint)' : 'var(--color-success-tint)',
                    color: ln.kind === 'removed' ? 'var(--color-danger)' : 'var(--color-success)',
                  }}
                >
                  {ln.kind === 'removed' ? '−' : '+'} {ln.text}
                </div>
              ))}
            </div>
          ))}
          {summary && (
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--color-stone)', lineHeight: 1.45 }}>
              {summary}
            </p>
          )}
        </div>
      )}

      <footer
        style={{
          marginTop: 'auto',
          borderTop: '1px solid var(--color-line)',
          padding: 16,
          background: 'var(--color-paper)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <form onSubmit={sendFollowup}>
          <input
            value={followup}
            onChange={(e) => setFollowup(e.target.value)}
            placeholder="e.g. a bit more space between the buttons"
            style={{
              width: '100%',
              height: 40,
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-line)',
              padding: '0 14px',
              fontSize: 13.5,
              background: 'var(--color-surface)',
              color: 'var(--color-ink)',
            }}
          />
        </form>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => window.open(`http://localhost:5183/requests/${request.id}`, '_blank')}
            style={{
              flex: 1,
              height: 42,
              border: 0,
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-violet)',
              color: 'var(--color-surface)',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            Open pull request
          </button>
          <button
            type="button"
            onClick={() => window.open(request.previewUrl || request.pageUrl, '_blank')}
            style={{
              height: 42,
              padding: '0 14px',
              border: '1px solid var(--color-line)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-surface)',
              fontSize: 13.5,
            }}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={handleDiscard}
            style={{
              height: 42,
              padding: '0 14px',
              border: '1px solid var(--color-line)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-surface)',
              color: 'var(--color-danger)',
              fontSize: 13.5,
            }}
          >
            Discard
          </button>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<SidePanelApp />);
