import type { RunStatus } from '@nudge/shared';

export type StatusTone = 'working' | 'review' | 'done' | 'stopped' | 'quiet';

// A Record, so adding a run status without choosing its colour is a type error.
export const STATUS_TONE: Record<RunStatus, StatusTone> = {
  awaiting_approval: 'working',
  queued: 'quiet',
  triaging: 'working',
  running: 'working',
  checking: 'working',
  waiting_for_input: 'working',
  pr_open: 'review',
  merged: 'done',
  needs_human: 'quiet',
  failed: 'stopped',
  closed: 'quiet',
  cancelled: 'quiet',
};
