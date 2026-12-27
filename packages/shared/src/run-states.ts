// Single source of truth for run state transitions.
// Every part of Nudge (API, worker, simulator, webhooks) moves status through transitionRun().

export type RunStatus =
  | 'awaiting_approval'
  | 'queued'
  | 'triaging'
  | 'needs_human'
  | 'running'
  | 'checking'
  | 'waiting_for_input'
  | 'pr_open'
  | 'merged'
  | 'closed'
  | 'failed'
  | 'cancelled';

export const ACTIVE_RUN_STATUSES: ReadonlySet<RunStatus> = new Set([
  'queued',
  'triaging',
  'running',
  'checking',
]);

export const TERMINAL_RUN_STATUSES: ReadonlySet<RunStatus> = new Set([
  'needs_human',
  'merged',
  'closed',
  'failed',
  'cancelled',
]);

const ALLOWED_TRANSITIONS: Record<RunStatus, ReadonlySet<RunStatus>> = {
  awaiting_approval: new Set(['queued', 'cancelled']),
  queued: new Set(['triaging', 'failed', 'cancelled']),
  triaging: new Set(['needs_human', 'running', 'failed', 'cancelled']),
  needs_human: new Set(['closed']),
  running: new Set(['checking', 'waiting_for_input', 'failed', 'cancelled']),
  waiting_for_input: new Set(['running', 'failed', 'cancelled']),
  checking: new Set(['running', 'pr_open', 'needs_human', 'failed', 'cancelled']),
  pr_open: new Set(['merged', 'closed', 'cancelled']),
  merged: new Set([]),
  closed: new Set([]),
  failed: new Set([]),
  cancelled: new Set([]),
};

export const MAX_ATTEMPTS = 3;

export class InvalidRunTransitionError extends Error {
  constructor(from: RunStatus, to: RunStatus, reason?: string) {
    super(`Invalid run transition: ${from} -> ${to}${reason ? ` (${reason})` : ''}`);
    this.name = 'InvalidRunTransitionError';
  }
}

export function canTransitionRun(from: RunStatus, to: RunStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export function transitionRun(
  from: RunStatus,
  to: RunStatus,
  opts?: { attempt?: number }
): RunStatus {
  if (!canTransitionRun(from, to)) {
    throw new InvalidRunTransitionError(from, to);
  }
  if (from === 'checking' && to === 'running' && opts?.attempt !== undefined) {
    if (opts.attempt > MAX_ATTEMPTS) {
      throw new InvalidRunTransitionError(from, to, `exceeded max attempts (${MAX_ATTEMPTS})`);
    }
  }
  return to;
}

export function isActiveStatus(status: RunStatus): boolean {
  return ACTIVE_RUN_STATUSES.has(status);
}

/** Not finished, but nothing is working on it: the agent asked something and needs a person. */
export function isWaitingStatus(status: RunStatus): boolean {
  return status === 'waiting_for_input';
}

export function statusLabel(status: RunStatus): string {
  switch (status) {
    case 'awaiting_approval':
      return 'Needs approval';
    case 'queued':
      return 'Queued';
    case 'triaging':
      return 'Triaging';
    case 'needs_human':
      return 'Sent to a person';
    case 'running':
      return 'Running';
    case 'checking':
      return 'Checking visually';
    case 'waiting_for_input':
      return 'Needs an answer';
    case 'pr_open':
      return 'PR open';
    case 'merged':
      return 'Merged';
    case 'closed':
      return 'Closed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
  }
}
