import type { RequestRecord } from '@nudge/shared';

export interface HistoryItem {
  key: string;
  label: string;
  at: string;
  tone: 'neutral' | 'active' | 'review' | 'success' | 'danger';
}

/** The milestones of a request, oldest first: sent, each run and its outcome, follow-ups, merge. */
export function requestHistory(req: RequestRecord): HistoryItem[] {
  const items: HistoryItem[] = [];
  const firstNotes = req.notes.filter((n) => n.kind !== 'followup').length;
  items.push({
    key: 'created',
    label: `${req.createdBy} sent ${firstNotes} ${firstNotes === 1 ? 'note' : 'notes'}`,
    at: req.createdAt,
    tone: 'neutral',
  });

  for (const note of req.notes) {
    if (note.kind === 'followup' && note.createdAt) {
      items.push({ key: note.id, label: `Follow-up: ${note.text}`, at: note.createdAt, tone: 'neutral' });
    }
  }

  req.runs.forEach((run, i) => {
    const name = req.runs.length > 1 ? `Run ${i + 1}` : 'Run';
    if (run.status === 'awaiting_approval') {
      items.push({ key: `${run.id}-approval`, label: `${name} is waiting for approval`, at: run.createdAt, tone: 'active' });
    }
    if (run.startedAt) {
      const by = run.approvedBy ? `, approved by ${run.approvedBy}` : i > 0 && run.triggeredBy ? ` by ${run.triggeredBy}` : '';
      items.push({ key: `${run.id}-start`, label: `${name} started${by}`, at: run.startedAt, tone: 'active' });
    }
    if (run.question) {
      items.push({ key: `${run.id}-question`, label: `${name} is waiting for an answer`, at: run.question.askedAt, tone: 'active' });
    }
    const at = run.finishedAt;
    if (!at) return;
    const key = `${run.id}-end`;
    if (run.status === 'pr_open' || run.status === 'merged') {
      const label = i === 0 ? `PR #${req.prNumber} opened` : `PR #${req.prNumber} updated`;
      items.push({ key, label, at, tone: 'review' });
    } else if (run.status === 'needs_human') {
      items.push({ key, label: 'Too big for a nudge, sent to a person', at, tone: 'danger' });
    } else if (run.status === 'failed') {
      items.push({ key, label: `${name} failed${run.error ? `: ${run.error}` : ''}`, at, tone: 'danger' });
    } else if (run.status === 'cancelled') {
      items.push({ key, label: `${name} cancelled`, at, tone: 'neutral' });
    }
  });

  if (req.status === 'merged') {
    const label = req.mergedBy ? `Merged by ${req.mergedBy}` : 'Merged';
    items.push({ key: 'merged', label, at: req.updatedAt, tone: 'success' });
  }

  return items.sort((a, b) => a.at.localeCompare(b.at));
}
