import type { RunRecord } from './api-types.js';

/** How long the agent has worked on a run by now. Time spent waiting for a person doesn't count. */
export function runSeconds(run: Pick<RunRecord, 'elapsedSec' | 'elapsedAt'>, now = Date.now()): number {
  const since = run.elapsedAt ? (now - new Date(run.elapsedAt).getTime()) / 1000 : 0;
  return Math.floor(run.elapsedSec + Math.max(0, since)); // a computer's clock can be behind the server's
}
