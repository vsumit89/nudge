import { useState } from 'react';
import type { ModelCallRecord, RequestRecord, RunMessage, SandboxEvent } from '@nudge/shared';
import { api, ApiError } from '../api';
import { useLive } from './use-live';

/** What the agent did in one run. Null until the API has sent it. */
export interface AgentLog {
  runId: string;
  messages: RunMessage[] | null;
  modelCalls: ModelCallRecord[];
  events: SandboxEvent[] | null;
}

/** Adds new lines and replaces the ones that changed. */
function merge<T extends { position: number }>(old: T[] | null, next: T[]): T[] {
  const lines = new Map((old ?? []).map((line) => [line.position, line]));
  for (const line of next) lines.set(line.position, line);
  return [...lines.values()].sort((a, b) => a.position - b.position);
}

/** One request and its agent's work, kept up to date while the page is open. */
export function useRequest(id: string) {
  const [request, setRequest] = useState<RequestRecord | null>(null);
  const [log, setLog] = useState<AgentLog | null>(null);
  const [missing, setMissing] = useState(false);

  /** Right away, for after someone did something here. */
  const reload = () =>
    api
      .getRequest(id)
      .then(setRequest)
      .catch((err: Error) => {
        if (err instanceof ApiError && err.status === 404) setMissing(true);
      });

  /** A new run starts with an empty log. */
  const logOf = (old: AgentLog | null, runId: string): AgentLog =>
    old?.runId === runId ? old : { runId, messages: null, modelCalls: [], events: null };

  useLive(
    `/v1/requests/${encodeURIComponent(id)}/stream?work=true`,
    {
      request: (next: RequestRecord) => setRequest(next),
      messages: (next: { runId: string; messages: RunMessage[]; modelCalls: ModelCallRecord[] }) =>
        setLog((old) => {
          const base = logOf(old, next.runId);
          return { ...base, messages: merge(base.messages, next.messages), modelCalls: next.modelCalls };
        }),
      sandbox: (next: { runId: string; events: SandboxEvent[] }) =>
        setLog((old) => {
          const base = logOf(old, next.runId);
          return { ...base, events: merge(base.events, next.events) };
        }),
    },
    reload // it says why the stream was refused
  );

  return { request, log, missing, reload };
}
