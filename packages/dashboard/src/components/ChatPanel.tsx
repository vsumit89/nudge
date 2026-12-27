import { useMemo } from 'react';
import type { ModelCallRecord, RunMessage } from '@nudge/shared';
import { ChatMessage } from './ChatMessage';
import { Loading } from './Loading';

/** The agent's whole chat for one run: what it was told, what it thought, and every tool it used. */
export function ChatPanel({ items, calls }: { items: RunMessage[] | null; calls: ModelCallRecord[] }) {
  const { results, callOf } = useMemo(() => {
    const found = new Map<string, Extract<RunMessage, { role: 'tool_result' }>>();
    const priced = new Map<number, ModelCallRecord>(); // by the first message each call wrote
    const seen = new Set<number>();
    for (const m of items ?? []) {
      if (m.role === 'tool_result') found.set(m.callId, m);
      if (m.role !== 'ai' || m.modelCallId === null || seen.has(m.modelCallId)) continue;
      seen.add(m.modelCallId);
      const call = calls.find((c) => c.id === m.modelCallId);
      if (call) priced.set(m.position, call);
    }
    return { results: found, callOf: priced };
  }, [items, calls]);

  if (!items) return <Loading label="loading the chat" />;
  if (items.length === 0) return <p className="px-[18px] py-4 text-sm text-muted-foreground">Nothing has been said yet.</p>;
  return (
    <ol>
      {items.map((m) => (
        <ChatMessage
          key={m.position}
          message={m}
          result={m.role === 'tool_call' ? results.get(m.callId) : undefined}
          call={callOf.get(m.position)}
        />
      ))}
    </ol>
  );
}
