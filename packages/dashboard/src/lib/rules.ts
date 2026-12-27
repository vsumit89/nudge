import type { RepoRecord, RepoRules } from '@nudge/shared';

export type Limits = RepoRules['limits'];
export type LimitKey = keyof Limits;

/** Everything on the Rules tab. Which agent does the work is chosen under Setup. */
export type PageRules = Omit<RepoRules, 'triage'> & { agentsMd: string };

/** Changes that aren't saved yet, and the AGENTS.md they started from. */
export interface RulesDraft {
  rules: PageRules;
  agentsMdBefore: string;
}

export const pageRules = ({ rules: { triage: _, ...rules }, agentsMd }: RepoRecord): PageRules => ({ ...rules, agentsMd });

export interface ConfigLine {
  text: string;
  /** A section's name rather than a setting. */
  heading?: boolean;
  /** Differs from what's saved. */
  changed?: boolean;
}

const limit = (value: number | null) => (value === null ? 'none' : String(value));
const lines = (text: string) => (text.trim() ? `${text.trimEnd().split('\n').length} lines` : 'empty');
const list = (paths: string[]) => `[${paths.join(', ')}]`;

/**
 * The settings as config lines, in a fixed order so two sets can be compared line by line.
 * `full` is what to compare when the line only sums it up.
 */
function settings(rules: PageRules): [string, [key: string, shown: string, full?: string][]][] {
  return [
    ['AGENTS.md', [['text', lines(rules.agentsMd), rules.agentsMd]]],
    [
      'limits',
      [
        ['files', limit(rules.limits.maxFiles)],
        ['lines', limit(rules.limits.maxLines)],
        ['tries', limit(rules.limits.maxTries)],
        ['minutes', limit(rules.limits.maxMinutes)],
      ],
    ],
    [
      'paths',
      [
        ['allow', list(rules.allowedPaths)],
        ['deny', list(rules.blockedPaths)],
      ],
    ],
    ['checks', rules.checks.map((c) => [c.id, String(c.enabled)])],
  ];
}

export function configLines(rules: PageRules, saved: PageRules): ConfigLine[] {
  const before = new Map(settings(saved).flatMap(([name, rows]) => rows.map(([key, shown, full = shown]) => [`${name}.${key}`, full])));
  return settings(rules).flatMap(([name, rows]) => [
    { text: `${name}:`, heading: true },
    ...rows.map(([key, shown, full = shown]) => ({ text: `${key}: ${shown}`, changed: before.get(`${name}.${key}`) !== full })),
  ]);
}

export const changedCount = (rules: PageRules, saved: PageRules): number =>
  configLines(rules, saved).filter((l) => l.changed).length;
