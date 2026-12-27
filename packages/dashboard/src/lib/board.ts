import type { RequestRecord, RunStatus } from '@nudge/shared';

export type BoardColumnId = 'queued' | 'working' | 'review' | 'person' | 'done';

export interface BoardColumnMeta {
  id: BoardColumnId;
  title: string;
  hint: string;
  dotClass: string;
}

export const BOARD_COLUMNS: BoardColumnMeta[] = [
  { id: 'queued', title: 'Queued', hint: 'Nothing waiting', dotClass: 'bg-muted-foreground' },
  { id: 'working', title: 'In progress', hint: 'No runs right now', dotClass: 'bg-marker' },
  { id: 'review', title: 'In review', hint: 'No PRs to review', dotClass: 'bg-violet-text' },
  { id: 'person', title: 'Needs a person', hint: 'Nothing stuck', dotClass: 'bg-destructive' },
  { id: 'done', title: 'Done', hint: 'Nothing finished yet', dotClass: 'bg-success' },
];

// A Record, so adding a run status without choosing its column is a type error.
const COLUMN_FOR_STATUS: Record<RunStatus, BoardColumnId> = {
  awaiting_approval: 'person',
  queued: 'queued',
  triaging: 'working',
  running: 'working',
  checking: 'working',
  pr_open: 'review',
  waiting_for_input: 'person',
  needs_human: 'person',
  failed: 'person',
  merged: 'done',
  closed: 'done',
  cancelled: 'done',
};

/** Requests per column, most recently updated first. */
export function groupByColumn(requests: RequestRecord[]): Record<BoardColumnId, RequestRecord[]> {
  const groups: Record<BoardColumnId, RequestRecord[]> = {
    queued: [],
    working: [],
    review: [],
    person: [],
    done: [],
  };
  for (const req of requests) groups[COLUMN_FOR_STATUS[req.status]].push(req);
  for (const list of Object.values(groups)) {
    list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return groups;
}

export type GroupBy = 'status' | 'person' | 'page';

export interface RequestGroup {
  id: string;
  title: string;
  dotClass?: string;
  requests: RequestRecord[];
}

/** Non-empty groups for the list view. Statuses keep board order; people and pages sort by name. */
export function groupRequests(requests: RequestRecord[], by: GroupBy): RequestGroup[] {
  if (by === 'status') {
    const columns = groupByColumn(requests);
    return BOARD_COLUMNS.map((c) => ({ ...c, requests: columns[c.id] })).filter((g) => g.requests.length);
  }
  // Two repos can both have a /settings page.
  const manyRepos = new Set(requests.map((r) => r.repoId)).size > 1;
  const groups = new Map<string, RequestRecord[]>();
  for (const req of [...requests].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const key = by === 'person' ? req.createdBy : manyRepos ? `${req.repoId} ${req.pagePath}` : req.pagePath;
    groups.set(key, [...(groups.get(key) ?? []), req]);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([title, list]) => ({ id: title, title, requests: list }));
}
