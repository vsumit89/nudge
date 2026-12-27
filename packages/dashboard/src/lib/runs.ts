import type { RunStep } from '@nudge/shared';

const ORDER: Record<RunStep['status'], number> = { done: 0, failed: 1, active: 1, waiting: 2 };

/** Steps in the order they happened: a step that stopped the run comes before the ones it never reached. */
export const inOrder = (steps: RunStep[]): RunStep[] => [...steps].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
