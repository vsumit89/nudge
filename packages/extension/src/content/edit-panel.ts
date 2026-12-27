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
  const text = state.text.replace(/\s+/g, ' ');
  return `<aside class="edit-panel panel" aria-label="Edit element">
    <div class="ep-top">
      <span class="ep-src" id="ep-src"></span>
      <button type="button" class="icon-btn" id="ep-close" aria-label="Close without saving" title="Close without saving (Esc)">×</button>
    </div>
    <div class="ep-body">
      ${
        state.initialText === null
          ? `<h2 class="ep-title">${escapeHtml(name)}</h2>`
          : `<textarea class="ep-title ${text.length > 60 ? 'long' : ''}" id="ep-text" rows="1" aria-label="Text" placeholder="No text" spellcheck="false">${escapeHtml(text)}</textarea>`
      }
      <div class="ep-props">
        <div class="ep-prop">
          <span class="ep-name" id="ep-target-lbl">Applies to</span>
          <details class="ep-pick" id="ep-target">
            <summary aria-labelledby="ep-target-lbl ep-target-now"><span id="ep-target-now"></span></summary>
            <div class="ep-pick-menu" id="ep-targets"></div>
          </details>
        </div>
        <div class="ep-prop">
          <span class="ep-name">Classes</span>
          <div class="ep-tags"><span id="ep-tags"></span><button type="button" class="ep-add" data-begin="." aria-label="Add class">+ Add</button></div>
        </div>
        <div class="ep-prop">
          <label class="ep-name" for="ep-note">Note</label>
          <input class="ep-inline" id="ep-note" maxlength="2000" placeholder="Add a note for the agent" autocomplete="off" value="${escapeHtml(state.note)}" />
        </div>
      </div>
      <div id="ep-editor"></div>
    </div>
    <div class="ep-foot">
      <span id="ep-status" role="status"></span>
      <button type="button" class="ep-add" id="ep-reset" hidden>Reset</button>
      <button type="button" class="btn-ink" id="ep-keep">Done</button>
    </div>
  </aside>`;
}

const targetHtml = (label: string, hint: string, on: boolean, data: string): string =>
  `<button type="button" ${data} aria-pressed="${on}"><span>${escapeHtml(label)}</span><small>${escapeHtml(hint)}</small></button>`;

/** Redraws only when something changed, so focus isn't lost while typing elsewhere. */
function draw(el: HTMLElement, html: string): void {
  if (el.dataset.drawn === html) return;
  el.innerHTML = html;
  el.dataset.drawn = html;
}

/** Updates the parts that depend on state, leaving inputs in place so typing keeps its cursor. */
export function refreshEditPanel(shadow: ShadowRoot, state: EditState, tokens: Token[], pageClasses: Map<string, number>): void {
  const { target } = state;
  const { source } = placeOf(state.el, target.scope === 'component');
  const src = shadow.getElementById('ep-src')!;
  src.textContent = `${state.el.tagName.toLowerCase()} · ${shortSource(source)}`;
  src.title = source;

  const now = shadow.getElementById('ep-target-now')!;
  now.textContent = target.scope === 'class' ? `.${target.className}` : target.scope === 'component' ? 'This component, everywhere' : 'This element';
  now.classList.toggle('wide', target.scope !== 'instance'); // changes more than what was clicked
  const isClass = (name: string) => target.scope === 'class' && target.className === name;
  draw(
    shadow.getElementById('ep-targets')!,
    [
      targetHtml('This element', 'only here', target.scope === 'instance', 'data-scope="instance"'),
      ...state.classes.map((name) => {
        const count = pageClasses.get(name) ?? 0;
        return targetHtml(`.${name}`, count ? `${count} on this page` : 'new class', isClass(name), `data-class="${escapeHtml(name)}"`);
      }),
      targetHtml('This component', 'everywhere it is used', target.scope === 'component', 'data-scope="component"'),
    ].join('')
  );
  draw(
    shadow.getElementById('ep-tags')!,
    state.classes
      .map((c) => `<span class="ep-tag"><span>${escapeHtml(c)}</span><button type="button" data-unclass="${escapeHtml(c)}" aria-label="Remove class ${escapeHtml(c)}" title="Remove this class">×</button></span>`)
      .join('')
  );

  const count = editChanges(state, tokens).length;
  shadow.getElementById('ep-status')!.textContent = count ? `${count} ${count === 1 ? 'change' : 'changes'}` : 'Only you see this for now';
  shadow.getElementById('ep-reset')!.hidden = !count;
}

export const EDIT_CSS = `
  .icon-btn {
    width: 32px; height: 32px; flex: none; border: 0; background: transparent;
    color: var(--color-stone); font-size: 21px; line-height: 1; display: inline-flex; align-items: center; justify-content: center;
  }
  .icon-btn:hover { background: var(--color-raised); color: var(--color-ink); }
  .edit-panel {
    position: fixed; top: 16px; right: 16px; bottom: 16px; width: 400px; max-width: calc(100vw - 32px);
    pointer-events: auto; display: flex; flex-direction: column; z-index: 2147483646;
  }
  .ep-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 10px 0 40px; }
  .ep-src { min-width: 0; font: 12px var(--font-code); color: var(--color-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The left margin holds the editor's + button. Everything else lines up with the text. */
  .ep-body { flex: 1; overflow-y: auto; padding: 14px 24px 24px 40px; }
  .ep-title {
    display: block; width: 100%; margin: 0; padding: 0; border: 0; outline: 0; background: transparent; color: var(--color-ink);
    font: 600 26px/1.25 var(--font-ui); letter-spacing: -.01em; overflow-wrap: anywhere;
  }
  textarea.ep-title { field-sizing: content; max-height: 200px; resize: none; }
  .ep-title.long { font-size: 15px; font-weight: 400; line-height: 1.5; letter-spacing: 0; }
  .ep-props { margin: 18px 0 14px; padding-bottom: 14px; border-bottom: 1px solid var(--color-line-soft); }
  .ep-prop { display: flex; align-items: flex-start; font-size: 14px; line-height: 22px; }
  .ep-name { flex: none; width: 92px; padding: 5px 0; color: var(--color-stone); }
  .ep-pick { position: relative; flex: 1; min-width: 0; }
  .ep-pick summary { padding: 5px 8px; cursor: pointer; list-style: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ep-pick summary:hover, .ep-pick[open] summary, .ep-inline:hover, .ep-inline:focus { background: var(--color-raised); }
  .ep-pick summary::after { content: '▾'; margin-left: 8px; color: var(--color-faint); }
  .ep-pick .wide { color: var(--color-violet-soft); background: var(--color-violet-tint); box-shadow: 0 0 0 3px var(--color-violet-tint); }
  .ep-pick-menu {
    position: absolute; top: 100%; left: 0; right: 0; z-index: 4; margin-top: 4px; padding: 6px; max-height: 260px; overflow-y: auto;
    background: var(--color-raised); border: 1px solid var(--color-line); box-shadow: var(--shadow-float); animation: ce-in 120ms ease-out;
  }
  .ep-pick-menu button {
    display: flex; align-items: baseline; justify-content: space-between; gap: 10px; width: 100%; padding: 6px 8px; border: 0;
    background: transparent; color: var(--color-ink); font-size: 14px; line-height: 22px; text-align: left;
  }
  .ep-pick-menu span { min-width: 0; overflow-wrap: anywhere; }
  .ep-pick-menu small { flex: none; font-size: 12px; color: var(--color-stone); }
  .ep-pick-menu button:hover { background: var(--color-line-soft); }
  .ep-pick-menu [aria-pressed="true"] { background: var(--color-violet-tint); }
  .ep-tags { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px 0 4px 8px; }
  #ep-tags { display: contents; }
  .ep-tag { display: inline-flex; max-width: 100%; background: var(--color-raised); font: 12.5px/24px var(--font-code); }
  .ep-tag > span { padding-left: 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ep-tag button { flex: none; width: 22px; padding: 0; border: 0; background: transparent; color: var(--color-faint); font-size: 14px; }
  .ep-tag button:hover { color: var(--color-danger); }
  .ep-add { height: 24px; padding: 0 6px; border: 0; background: transparent; color: var(--color-faint); font: 14px var(--font-ui); }
  .ep-add:hover { background: var(--color-raised); color: var(--color-ink); }
  .ep-inline { flex: 1; min-width: 0; height: 32px; padding: 0 8px; border: 0; outline: 0; background: transparent; color: var(--color-ink); font: 14px var(--font-ui); }
  .ep-error { margin-top: 5px; font-size: 13px; color: var(--color-danger); overflow-wrap: anywhere; }
  .ep-foot { display: flex; align-items: center; gap: 8px; padding: 12px 16px 14px 40px; font-size: 13px; color: var(--color-stone); }
  .ep-foot .btn-ink { margin-left: auto; }
  ${CSS_EDITOR_CSS}
`;
