import type { RequestRecord } from '@nudge/shared';
import { DASHBOARD_URL } from '../address';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';

interface TooBigProps {
  request: RequestRecord;
  onSplit: () => void;
  onDismiss: () => void;
}

/** Shown after the agent handed a request to a person because it was too large. */
export function TooBig({ request, onSplit, onDismiss }: TooBigProps) {
  return (
    <main className="popup">
      <header className="bar">
        <Logo />
        <span className="mono">request #{request.number}</span>
      </header>
      <div className="pad stack">
        <span className="status" style={{ alignSelf: 'flex-start' }}>
          Sent to a person
        </span>
        <h1>This is bigger than a nudge</h1>
        <p className="muted">
          {request.triage?.reason || 'Your notes ask for a larger change across multiple areas.'}
        </p>
        <section className="panel">
          <p className="mono">why</p>
          <ul>
            {(request.triage?.reasons ?? ['Exceeds the allowed file limit for one run.']).map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>
        <Button main onClick={() => window.open(`${DASHBOARD_URL}/requests/${request.id}`, '_blank')}>
          Open the request
        </Button>
        <Button onClick={onSplit}>Split into smaller notes</Button>
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </main>
  );
}
