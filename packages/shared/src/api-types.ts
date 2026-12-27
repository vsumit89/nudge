import type { z } from 'zod';
import type { Token } from './parse-tokens.js';
import type { HarnessProviderId } from './harness.js';
import type { Note as NoteSchema, TokenChange as TokenChangeSchema } from './request-schema.js';
import type { RunStatus } from './run-states.js';

export type NotePayload = z.infer<typeof NoteSchema>;
export type TokenChangePayload = z.infer<typeof TokenChangeSchema>;

export type Currency = 'USD' | 'INR';

export type RepoStatus = 'ready' | 'setting_up' | 'not_set_up';

export interface RepoSetupStep {
  id: 'github_app' | 'agents_md' | 'source_plugin' | 'staging_url';
  title: string;
  description: string;
  done: boolean;
  codeSnippet?: string;
  value?: string;
}

export interface RepoRules {
  allowedPaths: string[];
  blockedPaths: string[];
  /** Null is no limit. */
  limits: {
    maxFiles: number | null;
    maxLines: number | null;
    maxTries: number | null;
    maxMinutes: number | null;
  };
  checks: {
    id: string;
    label: string;
    command?: string;
    enabled: boolean;
  }[];
  triage: {
    guidance: string;
    triageModel: string;
    agentModel: string;
    workerProvider: HarnessProviderId;
  };
}

export interface RepoRecord {
  id: string; // e.g. 'acme/web'
  urlPatterns: string[];
  defaultBranch: string;
  /** Set once it's connected through GitHub (or another code host) rather than typed in by hand. */
  codeHost: string | null;
  /** Whether the running site has source labels, as the extension last saw it. Null until it has looked. */
  sourceLabels: { found: boolean; page: string; checkedAt: string } | null;
  /** What the agent is told about this repo, in Markdown. Empty until someone writes it. */
  agentsMd: string;
  status: RepoStatus;
  setupSteps: RepoSetupStep[];
  rules: RepoRules;
  tokens: Token[];
  tokensSource?: {
    kind: 'json' | 'css';
    fileName: string;
    uploadedAt: string;
    tokenSetId: string;
  };
}

export interface DiffLine {
  kind: 'context' | 'removed' | 'added';
  lineNumber?: number;
  text: string;
}

export interface DiffFile {
  path: string;
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

export interface CheckResult {
  id: string;
  label: string;
  status: 'passed' | 'failed' | 'skipped' | 'running';
  detail?: string;
}

export interface RunStep {
  key: string;
  label: string;
  status: 'waiting' | 'active' | 'done' | 'failed';
  elapsedSec?: number;
}

export interface RunEventRecord {
  id: number;
  runId: string;
  type: string;
  data: Record<string, unknown>;
  at: string;
}

export interface RunRecord {
  id: string;
  requestId: string;
  status: RunStatus;
  attempt: number;
  provider: HarnessProviderId;
  model: string;
  steps: RunStep[];
  diffFiles: DiffFile[];
  summary?: string;
  checks: CheckResult[];
  tokensIn: number;
  tokensOut: number;
  /** In `currency`: what the model's host charges in. Never converted. */
  cost: number;
  currency?: Currency;
  /** False when a model call had no known price, so cost is too low. */
  costKnown: boolean;
  /** Set while the agent waits for an answer. */
  question?: RunQuestion;
  elapsedSec: number;
  /** When elapsedSec was counted. Only while the agent works; see runSeconds(). */
  elapsedAt?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  /** Who started this run, when a person did. */
  triggeredBy?: string;
  /** Who let it start, when a Requester asked for it. */
  approvedBy?: string;
  createdAt: string;
  events: RunEventRecord[];
}

export interface RunQuestion {
  id: string;
  text: string;
  /** Answers to pick from. People can always write their own. */
  options: string[];
  askedAt: string;
}

/** One line of the agent's chat. */
export type RunMessage = { position: number; modelCallId: number | null; at: string } & (
  | { role: 'user'; text: string; /** Nudge wrote it, not a person. */ auto?: boolean; answerTo?: string; by?: string; images?: string[] }
  | { role: 'ai'; text: string; reasoning?: string }
  | { role: 'tool_call'; callId: string; name: string; args: Record<string, unknown> }
  | { role: 'tool_result'; callId: string; ok: boolean; text: string }
);

export interface ModelCallRecord {
  id: number;
  model: string;
  /** Includes tokensCached. */
  tokensIn: number;
  tokensCached: number;
  /** Includes tokensReasoning. */
  tokensOut: number;
  tokensReasoning: number;
  /** In `currency`, as the model's host charges it. Null when the price isn't known. */
  cost: number | null;
  currency: Currency | null;
  /** The price may have changed since it was last checked. */
  estimated: boolean;
  durationMs: number | null;
  finishReason: string | null;
}

/** GET /v1/runs/:id/messages */
export interface RunMessagesResponse {
  messages: RunMessage[];
  modelCalls: ModelCallRecord[];
}

/** One thing that happened in the sandbox. */
export interface SandboxEvent {
  position: number;
  kind:
    | 'created'
    | 'code_loaded'
    | 'install'
    | 'network_off'
    | 'command'
    | 'file_changed'
    | 'change_undone'
    | 'check'
    | 'removed';
  callId: string | null;
  /** The command, or the file. */
  detail: string;
  exitCode: number | null;
  output: string;
  truncated: boolean;
  /** Null while it's still going. */
  durationMs: number | null;
  at: string;
}

/** GET /v1/runs/:id/sandbox */
export interface SandboxEventsResponse {
  events: SandboxEvent[];
}

export interface StoredNote {
  id: string;
  position: number;
  kind: NotePayload['kind'] | 'followup';
  text: string;
  source?: string;
  tag?: string;
  component?: string;
  payload?: NotePayload;
  createdAt?: string;
}

export interface TriageInfo {
  verdict: 'fix' | 'needs_human';
  reason?: string;
  reasons?: string[];
  estimatedFiles?: number;
}

export interface RequestRecord {
  id: string;
  number: number;
  title: string;
  repoId: string;
  createdBy: string;
  pageUrl: string;
  pagePath: string;
  buildSha: string;
  viewport?: { width: number; height: number; dpr: number; theme?: 'light' | 'dark' };
  screenshotKey?: string;
  annotatedScreenshotKey?: string;
  status: RunStatus;
  triage?: TriageInfo;
  branch?: string;
  prNumber?: number;
  prUrl?: string;
  previewUrl?: string;
  mergedWithoutEdits?: boolean;
  mergedBy?: string;
  filesSummary?: string;
  notes: StoredNote[];
  runs: RunRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Requester' | 'Reviewer' | 'Admin';
  requestsCount: number;
}

export interface WorkspaceSettings {
  team: TeamMember[];
  notifications: {
    slackChannel: string;
    onPrReady: boolean;
    onNeedsHuman: boolean;
    onEveryRun: boolean;
  };
  budget: {
    monthlyLimit: number;
    /** The limit only counts costs in this currency. */
    currency: Currency;
    usedThisMonth: Partial<Record<Currency, number>>;
    pauseAtLimit: boolean;
  };
  defaultWorkerProvider: HarnessProviderId;
}

export interface DashboardMetrics {
  mergedWithoutEditsPct: number;
  medianRunSec: number;
  openRequests: number;
  sentToHuman: number;
}

export interface RequestsListResponse {
  metrics: DashboardMetrics;
  requests: RequestRecord[];
}

export interface ResolveRepoResponse {
  matched: boolean;
  repo: RepoRecord | null;
  ready: boolean;
  missingSteps: string[];
}

export type MemberRole = TeamMember['role'];

export type OrgSettings = Omit<WorkspaceSettings, 'team'>;

export interface OrgSummary {
  id: string;
  name: string;
  role: MemberRole;
}

/** What this person granted on a code host: one account and its repos. */
export interface CodeHostAccount {
  connectionId: string;
  account: string;
  repos: { name: string; private: boolean; defaultBranch: string; /** The org already has it. */ connected: boolean }[];
}

/** GET /v1/code-hosts */
export interface CodeHostInfo {
  id: string;
  name: string;
  /** False when this server has no credentials for the host yet. */
  configured: boolean;
  accounts: CodeHostAccount[];
}

/** GET /v1/me */
export interface MeResponse {
  user: { id: string; email: string; name: string; avatarUrl: string | null };
  /** The org this session is looking at; null until the person creates or joins one. */
  org: OrgSummary | null;
  orgs: OrgSummary[];
  /** Invites waiting for this person to accept. */
  invites: { id: string; orgName: string; role: MemberRole; invitedBy: string | null }[];
}

export interface PendingInvite {
  id: string;
  email: string;
  role: MemberRole;
  createdAt: string;
}

/** GET /v1/members */
export interface MembersResponse {
  members: (TeamMember & { avatarUrl: string | null })[];
  invites: PendingInvite[];
}
