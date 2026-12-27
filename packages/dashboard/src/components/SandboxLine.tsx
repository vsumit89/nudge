import type { SandboxEvent } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { Blocks } from './Blocks';

/** What Nudge itself did, rather than a command that was typed. */
const NOTE: Partial<Record<SandboxEvent['kind'], string>> = {
  created: 'sandbox started:',
  code_loaded: 'code loaded:',
  network_off: 'internet off:',
  file_changed: 'changed',
  change_undone: 'undone:',
  removed: 'sandbox removed',
};

/** The colours and cursor moves programs print, which mean nothing outside a real terminal. */
// eslint-disable-next-line no-control-regex
const CODES = /\x1b\[[0-9;?]*[A-Za-z]/g;

/** One command with what it printed, or one thing Nudge did. */
export function SandboxLine({ event, live }: { event: SandboxEvent; live: boolean }) {
  const note = NOTE[event.kind];
  const output = event.output.replace(CODES, '').trim();
  const failed = event.exitCode !== null && event.exitCode !== 0;

  return (
    <div className="mb-2.5 whitespace-pre-wrap break-words last:mb-0">
      {note ? (
        <div className={event.kind === 'change_undone' ? 'text-destructive' : 'text-muted-foreground'}>
          # {note} {event.detail}
        </div>
      ) : (
        <div>
          <span className="select-none text-success">$ </span>
          {event.detail}
          {event.durationMs !== null && event.durationMs >= 1000 && (
            <span className="select-none text-faint"> {(event.durationMs / 1000).toFixed(1)}s</span>
          )}
        </div>
      )}
      {output && <div className="text-muted-foreground">{output}</div>}
      {event.truncated && <div className="text-faint">… part of this output was too long to keep</div>}
      {failed && <div className="text-destructive">exit {event.exitCode}</div>}
      {event.durationMs === null && <div className={cn('text-marker', !live && 'text-faint')}>{live ? <Blocks /> : 'stopped before it finished'}</div>}
    </div>
  );
}
