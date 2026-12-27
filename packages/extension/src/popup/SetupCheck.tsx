import type { ReactNode } from 'react';

const MARK = { done: '✓', todo: '!', busy: '■' };

interface SetupCheckProps {
  /** A plain number is a step that's never "done", like trying it out. */
  state: 'done' | 'todo' | 'busy' | number;
  title: string;
  children: ReactNode;
}

/** One thing Nudge needs before it works on this page. */
export function SetupCheck({ state, title, children }: SetupCheckProps) {
  const known = typeof state === 'string';
  return (
    <li className="check" aria-busy={state === 'busy' || undefined}>
      <span className={known ? `box ${state}` : 'box'} aria-hidden="true">
        {known ? MARK[state] : state}
      </span>
      <div>
        <strong>{title}</strong>
        <p className="muted" style={{ fontSize: 13 }}>
          {children}
        </p>
      </div>
    </li>
  );
}
