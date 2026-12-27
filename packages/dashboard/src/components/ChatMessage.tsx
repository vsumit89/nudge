import type { ModelCallRecord, RunMessage } from '@nudge/shared';
import { formatMoney, formatTokens } from '@/lib/cost';
import { cn } from '@/lib/utils';

type Result = Extract<RunMessage, { role: 'tool_result' }>;

/** The part of a tool call that says what it was about. */
function about(args: Record<string, unknown>): string {
  const main = args.path ?? args.command ?? args.pattern ?? Object.values(args)[0] ?? '';
  return typeof main === 'string' ? main : JSON.stringify(main);
}

/** One line of the chat. A tool call shows what came back when it's opened. */
export function ChatMessage({ message, result, call }: { message: RunMessage; result?: Result; call?: ModelCallRecord }) {
  const box = 'mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words border border-line-soft bg-card p-3 font-mono text-xs';
  const row = 'border-b border-line-row px-[18px] py-3 last:border-b-0';
  const toggle = 'cursor-pointer font-mono text-xs transition-colors hover:text-foreground';

  if (message.role === 'tool_result') return null; // shown with its call

  if (message.role === 'tool_call') {
    return (
      <li className={row}>
        <details>
          <summary className={cn(toggle, 'break-words text-muted-foreground', result && !result.ok && 'text-destructive')}>
            <span className="text-violet-text">{message.name}</span> {about(message.args).slice(0, 160)}
            {result && !result.ok && ' · refused or failed'}
          </summary>
          <pre className={box}>{JSON.stringify(message.args, null, 2)}</pre>
          {result && <pre className={box}>{result.text || 'No output'}</pre>}
        </details>
      </li>
    );
  }

  if (message.role === 'user') {
    const who = message.auto ? 'nudge' : (message.by ?? 'request');
    const long = message.text.length > 400;
    return (
      <li className={cn(row, 'bg-violet-tint')}>
        <span className="font-mono text-xs text-violet-text">{who}</span>
        {long ? (
          <details>
            <summary className={cn(toggle, 'text-muted-foreground')}>What the agent was told, {message.text.split('\n').length} lines</summary>
            <pre className={box}>{message.text}</pre>
          </details>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.text}</p>
        )}
      </li>
    );
  }

  return (
    <li className={row}>
      <span className="flex flex-wrap justify-between gap-x-3 font-mono text-xs text-muted-foreground">
        <span>agent</span>
        {call && (
          <span>
            {formatTokens(call.tokensIn)} in · {formatTokens(call.tokensOut)} out ·{' '}
            {call.cost === null || !call.currency
              ? 'cost unknown'
              : `${call.estimated ? 'about ' : ''}${formatMoney(call.cost, call.currency)}`}
          </span>
        )}
      </span>
      {message.text && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.text}</p>}
      {message.reasoning && (
        <details className="mt-1">
          <summary className={cn(toggle, 'text-muted-foreground')}>Thinking</summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-[13px] text-muted-foreground">{message.reasoning}</p>
        </details>
      )}
    </li>
  );
}
