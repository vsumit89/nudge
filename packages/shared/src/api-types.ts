import type { z } from 'zod';
import type { Token } from './parse-tokens.js';
import type { HarnessProviderId } from './harness.js';
import type { Note as NoteSchema, TokenChange as TokenChangeSchema } from './request-schema.js';
import type { RunStatus } from './run-states.js';

export type NotePayload = z.infer<typeof NoteSchema>;
export type TokenChangePayload = z.infer<typeof TokenChangeSchema>;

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
  limits: {
    maxFiles: number;
    maxLines: number;
    maxTries: number;
    maxMinutes: number;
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
  agentsMdPreview: string;
}

export interface RepoRecord {
  id: string; // e.g. 'acme/web'
  urlPatterns: string[];
  defaultBranch: string;
  /** Set once it's connected through GitHub (or another code host) rather than typed in by hand. */
  codeHost: string | null;
  /** Whether the running site has source labels, as the extension last saw it. Null until it has looked. */
  sourceLabels: { found: boolean; page: string; checkedAt: string } | null;
  agentsMdFound: boolean;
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
  costUsd: number;
  elapsedSec: number;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  /** Who started this run, when a person did. */
  triggeredBy?: string;
  createdAt: string;
  events: RunEventRecord[];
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
    monthlyLimitUsd: number;
    usedThisMonthUsd: number;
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
