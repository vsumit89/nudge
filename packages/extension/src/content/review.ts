import type { TokenChangePayload } from '@nudge/shared';
import type { Target } from './edit-panel';

/** The API accepts at most this many notes in one request (CreateRequest in request-schema.ts). */
export const MAX_NOTES = 10;
/** And at most this many changes in one edit. */
const MAX_CHANGES = 20;

export interface ReviewItem {
  id: string;
  kind: 'element' | 'box' | 'edit';
  name: string;
  source: string;
  /** For a box: every file behind what's inside it. */
  files?: string[];
  text: string;
  target?: Target;
  changes?: TokenChangePayload[];
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

/** The files a box covers. The names are short; the whole path shows on hover. */
export function filesHtml(files: string[]): string {
  if (!files.length) return '<div class="files">No files found in this box</div>';
  const names = files.map((f) => {
    const [name, folder] = f.split('/').reverse();
    // Many files are called index.tsx, so those say which folder.
    return `<li title="${escapeHtml(f)}">${escapeHtml(name.startsWith('index.') && folder ? `${folder}/${name}` : name)}</li>`;
  });
  return `<div class="files"><span>${files.length === 1 ? '1 file' : `${files.length} files`} inside</span><ul>${names.join('')}</ul></div>`;
}

function itemHtml(item: ReviewItem, i: number): string {
  const changes = (item.changes ?? [])
    .map(
      (c) => `<div class="ep-ch-row"><strong>${escapeHtml(c.property)}</strong>
        <span class="rv-from">${escapeHtml(c.from)}</span><span aria-label="to">→</span><span class="rv-to">${escapeHtml(c.to)}</span></div>`
    )
    .join('');
  const where =
    item.target?.scope === 'component'
      ? 'every use of this component'
      : item.target?.scope === 'class'
        ? `everything with .${escapeHtml(item.target.className)}`
        : '';
  const label = item.kind === 'edit' ? 'Note for the agent (optional)' : 'What should change';
  return `<li class="rv-item">
    <span class="pin rv-pin ${item.kind === 'box' ? 'bx-pin' : 'el'}">${i + 1}</span>
    <div class="rv-main">
      <div class="rv-row">
        <strong>${escapeHtml(item.name)}</strong>
        <button type="button" class="btn-ghost rv-remove" data-remove="${item.id}" aria-label="Remove change ${i + 1}">Remove</button>
      </div>
      ${item.files ? filesHtml(item.files) : `<div class="rv-src"><span class="src">${escapeHtml(item.source)}${where && ' · '}</span>${where}</div>`}
      ${changes ? `<div class="ep-changes">${changes}</div>` : ''}
      <textarea class="rv-text" data-note="${item.id}" rows="2" maxlength="2000" aria-label="${label}, change ${i + 1}" placeholder="${label}">${escapeHtml(item.text)}</textarea>
    </div>
  </li>`;
}

/** Everything about to be sent, so nothing reaches the agent unseen. */
export function reviewHtml(items: ReviewItem[], opts: { repo: string; page: string; problem: string }): string {
  const count = items.length === 1 ? '1 change' : `${items.length} changes`;
  const tooMany = items.length > MAX_NOTES ? `Send up to ${MAX_NOTES} changes at a time. Remove ${items.length - MAX_NOTES} to continue.` : '';
  const long = items.findIndex((i) => (i.changes?.length ?? 0) > MAX_CHANGES);
  const tooLong = long >= 0 ? `Change ${long + 1} edits more than ${MAX_CHANGES} things. Take some out to continue.` : '';
  const problem = tooMany || tooLong || opts.problem;
  return `
    <div class="rv-head">
      <h2 id="rv-title">Review ${count}</h2>
      <p>Nothing is sent until you confirm. The agent will work on ${opts.repo ? `<b>${escapeHtml(opts.repo)}</b>, ` : ''}page <b>${escapeHtml(opts.page)}</b>.</p>
    </div>
    <ol class="rv-list">${items.map(itemHtml).join('')}</ol>
    ${problem ? `<p class="rv-problem" role="alert">${escapeHtml(problem)}</p>` : ''}
    <div class="rv-foot">
      <button type="button" class="btn-ghost" id="rv-back">Keep editing</button>
      <button type="button" class="send-btn" id="rv-send" ${tooMany || tooLong ? 'disabled' : ''}>Confirm and send ${count}</button>
    </div>`;
}

export const REVIEW_CSS = `
  .review {
    width: 560px; max-width: calc(100vw - 32px); max-height: calc(100vh - 48px); padding: 0;
    color: var(--color-ink); font-family: var(--font-ui); overflow: hidden;
  }
  .review[open] { display: flex; flex-direction: column; animation: rv-in 180ms ease-out; }
  .review::backdrop { background: color-mix(in srgb, var(--color-paper) 75%, transparent); }
  @keyframes rv-in { from { opacity: 0; transform: translateY(8px); } }
  .rv-head { padding: 18px 22px 14px; border-bottom: 1px solid var(--color-line-soft); }
  .rv-head h2 { margin: 0; font: 900 32px/1.05 var(--font-display); }
  .rv-head p { margin: 8px 0 0; font-size: 14px; line-height: 1.5; color: var(--color-stone); overflow-wrap: anywhere; }
  .rv-list { flex: 1; min-height: 0; overflow-y: auto; margin: 0; padding: 0 22px; list-style: none; }
  .rv-item { display: flex; gap: 12px; padding: 16px 0; border-bottom: 1px solid var(--color-line-row); }
  .rv-item:last-child { border-bottom: 0; }
  .rv-head b { font-weight: 500; color: var(--color-ink); }
  .rv-row strong { font-size: 15px; font-weight: 500; }
  .pin.rv-pin { position: static; width: 24px; height: 24px; flex: none; box-shadow: none; }
  .rv-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
  .rv-row { display: flex; align-items: center; gap: 8px; font-size: 14px; }
  .rv-remove { margin-left: auto; height: 28px; padding: 0 10px; }
  .rv-remove:hover { background: var(--color-danger-tint); color: var(--color-danger); }
  .rv-src { font: 12px var(--font-code); color: var(--color-violet-text); overflow-wrap: anywhere; }
  .files { font: 12px/1.5 var(--font-code); color: var(--color-stone); }
  .files ul { display: flex; flex-wrap: wrap; gap: 5px; max-height: 96px; overflow-y: auto; margin: 6px 0 0; padding: 0; list-style: none; }
  .files li { padding: 1px 7px; background: var(--color-violet-tint); color: var(--color-violet-soft); overflow-wrap: anywhere; }
  .rv-from { color: var(--color-danger); text-decoration: line-through; }
  .rv-to { color: var(--color-success); }
  .rv-text {
    width: 100%; padding: 8px 10px; border: 1px solid var(--color-line); resize: vertical;
    font: 14px/1.45 var(--font-ui); color: var(--color-ink); background: var(--color-paper);
  }
  .rv-problem { margin: 0; padding: 10px 22px; font-size: 13px; background: var(--color-danger-tint); color: var(--color-danger); }
  .rv-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 22px 17px; border-top: 1px solid var(--color-line-soft); }
  .send-btn:disabled { opacity: .5; cursor: default; }
  button:focus-visible, .rv-text:focus-visible { outline: 2px solid var(--color-violet-text); outline-offset: 1px; }
  @media (prefers-reduced-motion: reduce) { *, .review[open] { animation: none !important; transition: none !important; } }
`;
