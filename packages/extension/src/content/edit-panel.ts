import { matchToken, type Token, type TokenChangePayload } from '@nudge/shared';
import { CSS_EDITOR_CSS } from './css-editor';
import { parseDeclarations } from './css-text';
import { escapeHtml } from './review';
import { placeOf, shortSource } from './source';

/** What the styles are for: only this element, everything with a class, or every use of the component. */
export type Target = { scope: 'instance' | 'component' } | { scope: 'class'; className: string };

export interface EditState {
  /** Marks the element on the page while its preview is showing. */
  id: string;
  el: HTMLElement;
  target: Target;
  /** Computed styles from before any preview. */
  initial: Record<string, string>;
  /** Null when the element contains other elements, so its text can't be edited as one string. */
  initialText: string | null;
  initialClasses: string[];
  classes: string[];
  css: string;
  /** The CSS with a highlighted suggestion filled in. Shown on the page, never sent. */
  trial: string | null;
  text: string;
  note: string;
}

// Listing a computed style yields longhands only, but people write shorthands.
const SHORTHANDS = [
  'padding', 'margin', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color',
  'border-width', 'border-style', 'border-radius', 'background', 'font', 'flex', 'gap', 'inset', 'overflow', 'outline',
  'text-decoration', 'transition', 'grid-area', 'place-items', 'place-content',
];

export function snapshotStyles(el: HTMLElement): Record<string, string> {
  const cs = getComputedStyle(el);
  return Object.fromEntries([...Array.from(cs), ...SHORTHANDS].map((p) => [p, cs.getPropertyValue(p)]));
}

/** The styles written so far; the last one wins when a property is repeated. */
function chosen(css: string): Record<string, string> {
  return Object.fromEntries(parseDeclarations(css).filter((d) => d.valid).map((d) => [d.name, d.value]));
}

/** The page may not define the design system's variables, so previews use their real values. */
function withTokenValues(value: string, tokens: Token[]): string {
  return value.replace(/var\(--([\w-]+)\)/g, (whole, name) => {
    const token = tokens.find((t) => t.name === name);
    return token ? (token.resolved ?? token.value) : whole;
  });
}

export function previewRule(state: EditState, tokens: Token[]): string {
  const lines = Object.entries(chosen(state.trial ?? state.css)).map(([prop, value]) => `${prop}: ${withTokenValues(value, tokens)} !important;`);
  const selector = state.target.scope === 'class' ? `.${CSS.escape(state.target.className)}` : `[data-nudge-edit="${state.id}"]`;
  return lines.length ? `${selector} { ${lines.join(' ')} }` : '';
}

export function editChanges(state: EditState, tokens: Token[]): TokenChangePayload[] {
  const changes: TokenChangePayload[] = [];
  for (const [prop, value] of Object.entries(chosen(state.css))) {
    const before = state.initial[prop]?.trim() ?? '';
    const name = value.match(/^var\(--([\w-]+)\)$/)?.[1];
    if (name && tokens.some((t) => t.name === name)) {
      const from = matchToken(tokens, prop, before)?.name ?? (before || 'not set');
      if (from !== name) changes.push({ property: prop, from, to: name, isToken: true });
    } else if (value !== before) {
      changes.push({ property: prop, from: before || 'not set', to: value, isToken: false });
    }
  }
  if (state.classes.join(' ') !== state.initialClasses.join(' ')) {
    changes.push({ property: 'class', from: state.initialClasses.join(' ') || 'none', to: state.classes.join(' ') || 'none', isToken: false });
  }
  if (state.initialText !== null && state.text !== state.initialText) {
    changes.push({ property: 'text', from: state.initialText, to: state.text, isToken: false });
  }
  return changes;
}

export function editPanelHtml(state: EditState, name: string): string {
  return `<aside class="edit-panel" aria-label="Edit element">
    <div class="ep-head">
      <div style="display:flex;align-items:center;gap:8px">
        <strong style="font-family:var(--font-display);font-size:18px">Edit element</strong>
        <span class="chip" id="ep-src"></span>
        <button type="button" class="icon-btn" id="ep-close" aria-label="Close without saving" title="Close (Esc)">×</button>
      </div>
      <span style="font-size:12px;color:var(--color-stone)">${escapeHtml(name)} · changes show live, only for you</span>
    </div>
    <div class="ep-body">
      <div>
        <div class="ep-lbl" id="ep-target-lbl">Style for</div>
        <div class="ep-targets" id="ep-targets" role="group" aria-labelledby="ep-target-lbl"></div>
      </div>
      <div>
        <div class="ep-row">
          <span class="ep-lbl">Styles</span>
          <button type="button" class="ep-key" data-begin="/"><kbd>/</kbd> Add style</button>
          <button type="button" class="ep-key" data-begin="."><kbd>.</kbd> Add class</button>
          <button type="button" class="ep-key" data-begin="/token ">Add token</button>
        </div>
        <div id="ep-editor"></div>
        <p class="ep-help" id="ce-help">Arrow keys preview on the page, Enter picks. Alt+↑↓ changes a number.</p>
      </div>
      ${
        state.initialText === null
          ? ''
          : `<div><label class="ep-lbl" for="ep-text">Text</label>
             <input class="ep-input" id="ep-text" style="margin-top:6px" value="${escapeHtml(state.text)}" /></div>`
      }
      <div id="ep-changes"></div>
      <div>
        <label class="ep-lbl" for="ep-note">Note for the agent (optional)</label>
        <input class="ep-input" id="ep-note" style="margin-top:6px" maxlength="2000" placeholder="Anything styles can't say" value="${escapeHtml(state.note)}" />
      </div>
    </div>
    <div class="ep-foot">
      <button type="button" class="btn-ghost" id="ep-reset">Reset</button>
      <button type="button" class="btn-ghost ep-keep" id="ep-keep">Keep and edit more</button>
      <button type="button" class="send-btn" id="ep-send">Review</button>
    </div>
  </aside>`;
}

function targetHtml(label: string, hint: string, on: boolean, data: string, removable = ''): string {
  return `<span class="ep-target ${on ? 'sel' : ''}">
    <button type="button" ${data} aria-pressed="${on}"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(hint)}</span></button>
    ${removable && `<button type="button" class="ep-unclass" data-unclass="${escapeHtml(removable)}" aria-label="Remove class ${escapeHtml(removable)}" title="Remove this class">×</button>`}
  </span>`;
}

/** Updates the parts that depend on state, leaving inputs in place so typing keeps its cursor. */
export function refreshEditPanel(shadow: ShadowRoot, state: EditState, tokens: Token[], pageClasses: Map<string, number>): void {
  const { target } = state;
  const { source } = placeOf(state.el, target.scope === 'component');
  const chip = shadow.getElementById('ep-src')!;
  chip.textContent = shortSource(source);
  chip.title = source;
  const isClass = (name: string) => target.scope === 'class' && target.className === name;
  const targets = [
    targetHtml('This element', 'only here', target.scope === 'instance', 'data-scope="instance"'),
    ...state.classes.map((name) => {
      const count = pageClasses.get(name) ?? 0;
      return targetHtml(`.${name}`, count ? `${count} on this page` : 'new class', isClass(name), `data-class="${escapeHtml(name)}"`, name);
    }),
    targetHtml('Shared component', 'all uses', target.scope === 'component', 'data-scope="component"'),
  ].join('');
  const box = shadow.getElementById('ep-targets')!;
  if (box.dataset.drawn !== targets) {
    box.innerHTML = targets;
    box.dataset.drawn = targets;
  }

  const changes = editChanges(state, tokens);
  shadow.getElementById('ep-changes')!.innerHTML = changes.length
    ? `<div class="ep-lbl" style="margin-bottom:6px">Changes (${changes.length})</div>
       <div class="ep-changes">${changes
         .map(
           (c) => `<div class="ep-ch-row"><strong>${escapeHtml(c.property)}</strong><span class="rv-from">${escapeHtml(c.from)}</span>
             <span aria-label="to">→</span><span class="rv-to">${escapeHtml(c.to)}</span></div>`
         )
         .join('')}</div>`
    : '';
}

export const EDIT_CSS = `
  .icon-btn {
    width: 32px; height: 32px; flex: none; border: 0; border-radius: var(--radius-md); background: transparent;
    color: var(--color-stone); font-size: 21px; line-height: 1; display: inline-flex; align-items: center; justify-content: center;
  }
  .icon-btn:hover { background: var(--color-paper); color: var(--color-ink); }
  .ep-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
  .ep-row .ep-lbl { flex: 1; }
  .ep-key { height: 26px; padding: 0 8px; border: 1px solid var(--color-line); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-ink); font-size: 12px; }
  .ep-key:hover { background: var(--color-paper); }
  .ep-key kbd { font: 600 12px var(--font-code); color: var(--color-violet); }
  .ep-help { margin: 6px 0 0; font-size: 11.5px; line-height: 1.5; color: var(--color-stone); }
  .ep-targets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; max-height: 150px; overflow-y: auto; }
  .ep-target { display: inline-flex; max-width: 100%; border: 1px solid var(--color-line); border-radius: var(--radius-md); background: var(--color-surface); overflow: hidden; }
  .ep-target button { border: 0; background: transparent; color: inherit; }
  .ep-target button:focus-visible { outline-offset: -3px; }
  .ep-target [aria-pressed] { min-width: 0; padding: 6px 9px; display: flex; flex-direction: column; gap: 1px; text-align: left; }
  .ep-target strong { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ep-target [data-class] strong { font: 600 11.5px var(--font-code); }
  .ep-target span { font-size: 10.5px; opacity: .8; }
  .ep-target:hover { background: var(--color-paper); }
  .ep-target.sel { background: var(--color-violet-tint); border-color: var(--color-violet); color: var(--color-violet-dark); }
  .ep-target .ep-unclass { width: 24px; flex: none; font-size: 15px; color: var(--color-stone); }
  .ep-target .ep-unclass:hover { background: var(--color-danger-tint); color: var(--color-danger); }
  .ep-error { margin-top: 5px; font-size: 12px; color: var(--color-danger); overflow-wrap: anywhere; }
  .ep-foot .btn-ghost, .ep-foot .send-btn { height: 38px; }
  .ep-keep { flex: 1; border: 1px solid var(--color-line); background: var(--color-surface); color: var(--color-ink); white-space: nowrap; }
  .ep-changes .ep-ch-row { overflow-wrap: anywhere; }
  .ep-input:focus-visible { outline: 3px solid var(--color-violet-ring); outline-offset: 1px; }
  ${CSS_EDITOR_CSS}
`;
