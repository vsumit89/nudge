// Swappable worker / coding-agent harness contract.
// Keeps the product flow, API, checks, and dashboard independent of which provider executes the fix.

export type HarnessProviderId =
  | 'simulated'
  | 'connection-test'
  | 'claude-code'
  | 'codex-cli'
  | 'gemini-cli'
  | 'opencode'
  | 'custom';

export interface HarnessProviderMeta {
  id: HarnessProviderId;
  name: string;
  description: string;
  commandHint: string;
  status: 'ready' | 'planned';
  models: string[];
  supportsLocalSandbox: boolean;
}

export const HARNESS_PROVIDERS: HarnessProviderMeta[] = [
  {
    id: 'simulated',
    name: 'Simulated runner',
    description: 'Streams realistic steps, diffs, checks, and preview updates so you can test the full product flow with zero setup.',
    commandHint: 'built-in simulator',
    status: 'ready',
    models: ['nudge-sim-v1'],
    supportsLocalSandbox: true,
  },
  {
    id: 'connection-test',
    name: 'Connection test',
    description: 'No AI. Always makes the same change to the RavenMail demo: in restore requests, Status moves left and Threats moves right. Opens a real pull request on GitHub, so you can see that everything is connected.',
    commandHint: 'one real pull request',
    status: 'ready',
    models: [],
    supportsLocalSandbox: false,
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    description: 'Runs claude -p inside a warm Docker worktree with AGENTS.md and design tokens.',
    commandHint: 'claude -p --output-format stream-json',
    status: 'planned',
    models: ['Claude Sonnet', 'Claude Opus', 'Claude Haiku'],
    supportsLocalSandbox: true,
  },
  {
    id: 'codex-cli',
    name: 'Codex CLI',
    description: 'Runs OpenAI Codex CLI headless in workspace-write sandbox mode.',
    commandHint: 'codex exec --sandbox workspace-write',
    status: 'planned',
    models: ['Codex', 'GPT-5'],
    supportsLocalSandbox: true,
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    description: 'Runs Gemini CLI headless against the checked-out worktree.',
    commandHint: 'gemini -p',
    status: 'planned',
    models: ['Gemini Pro', 'Gemini Flash'],
    supportsLocalSandbox: true,
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    description: 'Provider-agnostic open-source coding agent harness (MIT).',
    commandHint: 'opencode run',
    status: 'planned',
    models: ['Any configured model'],
    supportsLocalSandbox: true,
  },
  {
    id: 'custom',
    name: 'Nudge agent',
    description: "A real agent. Works on your code in a locked-down Docker sandbox, follows your rules, runs lint and types, asks when a note is unclear, and opens a pull request. Your code is sent to the model's host.",
    commandHint: 'opencode in docker',
    status: 'ready',
    models: ['deepseekv4.1-flash-1214', 'glm5.3-flash', 'glm5.3'],
    supportsLocalSandbox: true,
  },
];

export type HarnessEventKind =
  | 'log'
  | 'step_start'
  | 'step_done'
  | 'file_read'
  | 'file_edit'
  | 'check_result'
  | 'diff_ready'
  | 'needs_human'
  | 'question'
  | 'message'
  | 'sandbox'
  | 'usage'
  | 'done'
  | 'error';

export interface HarnessEvent {
  kind: HarnessEventKind;
  stepKey?: string;
  label: string;
  detail?: string;
  elapsedSec?: number;
  data?: Record<string, unknown>;
}

export interface HarnessRunOptions {
  cwd: string;
  prompt: string;
  allowedTools: string[];
  timeoutMs: number;
  model?: string;
  signal?: AbortSignal;
}

export interface AgentHarness {
  readonly id: HarnessProviderId;
  readonly name: string;
  run(opts: HarnessRunOptions): AsyncIterable<HarnessEvent>;
}
