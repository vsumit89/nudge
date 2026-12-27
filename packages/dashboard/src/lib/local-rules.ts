import type { RepoRecord } from '@nudge/shared';
import { pageRules, type LimitKey, type PageRules } from './rules';

/**
 * AGENTS.md and "No limit" were kept in the browser before the API could store them. This brings
 * them back as unsaved changes, until they're saved. Delete this file once nobody has any left.
 */
const keyOf = (repoId: string) => `nudge:rules:${repoId}`;

export function fromThisBrowser(repo: RepoRecord): PageRules | null {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(repo.id)) ?? 'null') as { agentsMd?: string; unlimited?: LimitKey[] } | null;
    if (!kept) return null;
    const rules = pageRules(repo);
    const off = Object.fromEntries((kept.unlimited ?? []).map((key) => [key, null]));
    return { ...rules, agentsMd: kept.agentsMd?.trim() ? kept.agentsMd : rules.agentsMd, limits: { ...rules.limits, ...off } };
  } catch {
    return null;
  }
}

export function forgetInThisBrowser(repoId: string): void {
  try {
    localStorage.removeItem(keyOf(repoId));
  } catch {
    // Storage is blocked, so there was nothing to forget.
  }
}
