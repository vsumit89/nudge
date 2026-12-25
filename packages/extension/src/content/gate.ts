import { escapeHtml } from './review';

/** Why Nudge can't be used yet. */
export type Gate = 'signed_out' | 'no_org';

const GOOGLE = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
  <path fill="var(--color-google-blue)" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/>
  <path fill="var(--color-google-green)" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
  <path fill="var(--color-google-yellow)" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z"/>
  <path fill="var(--color-google-red)" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
</svg>`;

/** Shown instead of the toolbar until the person can use Nudge. */
export function gateHtml(gate: Gate, notes: number): string {
  const [title, text, button] =
    gate === 'signed_out'
      ? ['Sign in to use Nudge', 'You need an account to leave notes and edit this page.', `<span class="g-logo">${GOOGLE}</span>Continue with Google`]
      : ['Finish setting up Nudge', 'Create or join an organization first. It takes a minute.', 'Open Nudge'];
  const kept = notes ? ` Your ${notes === 1 ? 'note is' : `${notes} notes are`} kept.` : '';
  return `<section class="gate" role="dialog" aria-labelledby="gate-title">
    <button type="button" class="icon-btn" id="gate-close" aria-label="Close Nudge" title="Close (Esc)">×</button>
    <span class="brand"><span class="mark"><i></i></span>nudge</span>
    <h2 id="gate-title">${title}</h2>
    <p>${escapeHtml(text + kept)}</p>
    <button type="button" class="gate-btn" id="gate-go">${button}</button>
  </section>`;
}

export const GATE_CSS = `
  .gate {
    position: fixed; left: 50%; bottom: 20px; width: 340px; max-width: calc(100vw - 24px); padding: 20px;
    transform: translateX(-50%); background: var(--color-surface); border-radius: var(--radius-xl);
    box-shadow: var(--shadow-float); pointer-events: auto; z-index: 2147483645;
    animation: gate-in 200ms cubic-bezier(.2,.8,.2,1);
  }
  @keyframes gate-in { from { opacity: 0; transform: translate(-50%, 12px); } }
  .gate .brand { padding: 0; }
  .gate .icon-btn { position: absolute; top: 12px; right: 12px; }
  .gate h2 { margin: 16px 0 4px; font: 700 20px/1.2 var(--font-display); }
  .gate p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-stone); }
  .gate-btn {
    margin-top: 16px; width: 100%; height: 44px; border: 0; border-radius: var(--radius-md); background: var(--color-ink);
    color: var(--color-surface); font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 10px;
  }
  .gate-btn:hover { background: color-mix(in srgb, var(--color-ink) 85%, var(--color-surface)); }
  .gate-btn:focus-visible { outline: 3px solid var(--color-violet-ring); outline-offset: 2px; }
  .g-logo { width: 24px; height: 24px; border-radius: var(--radius-sm); background: var(--color-surface); display: grid; place-items: center; }
  @media (prefers-reduced-motion: reduce) { .gate { animation: none; } }
`;
