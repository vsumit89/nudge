import { contextAt, parseDeclarations, type Context, type Declaration } from './css-text';
import { propertyByName } from './css-properties';
import { suggest, type Sources, type Suggestion } from './css-suggestions';
import { toHex } from './page-css';
import { escapeHtml } from './review';

export interface CssEditorOptions {
  value: string;
  sources: () => Sources;
  /** `trial` is the CSS with a highlighted suggestion filled in, to show on the page before it's chosen. */
  onChange: (css: string, trial: string | null) => void;
  onClass: (name: string, isNew: boolean) => void;
}

export type Trigger = '/' | '.' | '/token ';

export interface CssEditor {
  focus: () => void;
  /** Starts a new line with one of these, for people who'd rather click than type it. */
  begin: (trigger: Trigger) => void;
}

/** Suggestions that can be shown on the page before they're chosen. */
const canPreview = (s: Suggestion | undefined) => s?.kind === 'value' || s?.kind === 'token';

/** Whether the caret is still on this declaration, so it's too early to call it wrong. */
const isTyping = (text: string, d: Declaration, caret: number | null) =>
  caret !== null && caret >= d.start && /^[^\S\n]*$/.test(text.slice(d.end, caret));

/** Colours the text on top of the textarea, whose own text is see-through. */
function highlight(text: string, caret: number | null): string {
  let html = '';
  let at = 0;
  for (const d of parseDeclarations(text)) {
    html += escapeHtml(text.slice(at, d.start));
    if (d.valid) {
      html += `<span class="ce-name">${escapeHtml(text.slice(d.start, d.start + d.name.length))}</span>`;
      html += escapeHtml(text.slice(d.start + d.name.length, d.valueStart));
      html += `<span class="ce-value">${escapeHtml(text.slice(d.valueStart, d.end))}</span>`;
    } else html += `<span class="${isTyping(text, d, caret) ? '' : 'ce-bad'}">${escapeHtml(text.slice(d.start, d.end))}</span>`;
    at = d.end;
  }
  return `${html}${escapeHtml(text.slice(at))}\n`;
}

const LINE = 20; // px, the line height of .ce-text

/** A small CSS editor: "/" lists properties, then values; "/token" finds a design token; "." adds or creates a class. */
export function mountCssEditor(box: HTMLElement, opts: CssEditorOptions): CssEditor {
  box.innerHTML = `<div class="ce">
      <textarea class="ce-text ce-input" id="ep-css" spellcheck="false" autocomplete="off" autocapitalize="off"
        role="combobox" aria-label="Styles" aria-autocomplete="list" aria-expanded="false" aria-controls="ce-menu"
        aria-describedby="ce-help ce-errors" placeholder="Type / for a style, or . for a class"></textarea>
      <div class="ce-clip" aria-hidden="true"><pre class="ce-text ce-paint"></pre></div>
      <input type="color" class="ce-picker" tabindex="-1" aria-hidden="true" />
      <div class="ce-menu" id="ce-menu" role="listbox" aria-label="Suggestions" hidden></div>
    </div>
    <div id="ce-errors" role="status"></div>`;
  const input = box.querySelector<HTMLTextAreaElement>('.ce-input')!;
  const paint = box.querySelector<HTMLElement>('.ce-paint')!;
  const menu = box.querySelector<HTMLElement>('.ce-menu')!;
  const picker = box.querySelector<HTMLInputElement>('.ce-picker')!;
  const errors = box.querySelector<HTMLElement>('#ce-errors')!;
  input.value = opts.value;

  let ctx: Context | null = null;
  let items: Suggestion[] = [];
  let index = 0;
  let trial: string | null = null;
  let editing = false; // true while this code, not the person, changes the text

  const isFocused = () => (box.getRootNode() as ShadowRoot).activeElement === input;

  const draw = () => {
    const text = input.value;
    const caret = isFocused() ? input.selectionStart : null;
    paint.innerHTML = highlight(text, caret);
    input.style.height = `${paint.offsetHeight}px`; // grows with its text, so it never scrolls inside the panel
    errors.innerHTML = parseDeclarations(text)
      .filter((d) => !d.valid && !isTyping(text, d, caret))
      .map((d) => {
        const line = text.slice(d.start, d.end);
        return `<div class="ep-error">Not valid CSS, ignored: <code>${escapeHtml(line.length > 60 ? `${line.slice(0, 57)}…` : line)}</code></div>`;
      })
      .join('');
  };

  const setTrial = (next: string | null) => {
    if (next === trial) return;
    trial = next;
    opts.onChange(input.value, trial);
  };

  const closeMenu = () => {
    items = [];
    menu.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    setTrial(null);
  };

  const highlightItem = (next: number, preview: boolean) => {
    index = next;
    menu.querySelectorAll<HTMLElement>('.ce-item').forEach((el, i) => {
      el.classList.toggle('on', i === index);
      el.setAttribute('aria-selected', String(i === index));
      if (i === index && preview) el.scrollIntoView({ block: 'nearest' });
    });
    input.setAttribute('aria-activedescendant', `ce-item-${index}`);
    const item = items[index];
    setTrial(preview && ctx && canPreview(item) ? input.value.slice(0, ctx.start) + item.insert + input.value.slice(ctx.end) : null);
  };

  /** How far down the caret's line ends. Long lines wrap, so this has to be measured. */
  const caretBottom = (): number => {
    const walker = document.createTreeWalker(paint, NodeFilter.SHOW_TEXT);
    let left = input.selectionStart;
    let node = walker.nextNode() as Text;
    while (left > node.length) {
      left -= node.length;
      node = walker.nextNode() as Text;
    }
    const range = document.createRange();
    range.setStart(node, Math.max(0, left - 1));
    range.setEnd(node, left || 1);
    const rects = range.getClientRects();
    const lineBreak = left > 0 && node.data[left - 1] === '\n';
    return rects[rects.length - 1].bottom - paint.getBoundingClientRect().top + (lineBreak ? LINE : 0);
  };

  const openMenu = () => {
    ctx = input.selectionStart === input.selectionEnd ? contextAt(input.value, input.selectionStart) : null;
    items = suggest(ctx, opts.sources());
    if (!items.length) return closeMenu();
    menu.innerHTML = items
      .map(
        (s, i) => `<div class="ce-item" id="ce-item-${i}" role="option" data-i="${i}">
          ${s.swatch ? `<i style="background:${escapeHtml(s.swatch)}"></i>` : ''}<strong>${escapeHtml(s.title)}</strong><span>${escapeHtml(s.detail)}</span></div>`
      )
      .join('');
    menu.hidden = false;
    menu.scrollTop = 0;
    menu.style.top = `${caretBottom() + 4}px`;
    input.setAttribute('aria-expanded', 'true');
    highlightItem(0, false);
    menu.scrollIntoView({ block: 'nearest' });
  };

  /** Replaces part of the text the way typing would, so undo keeps working. */
  const replace = (start: number, end: number, text: string) => {
    editing = true;
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, end);
    if (start !== end || text) {
      const done = text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
      if (!done) input.setRangeText(text, start, end, 'end');
    }
    editing = false;
    trial = null;
    opts.onChange(input.value, null);
    draw();
  };

  const setValue = (start: number, end: number, value: string) => {
    const text = input.value;
    const space = text[start - 1] === ':' ? ' ' : '';
    if (text[end] === ';') {
      replace(start, end, space + value);
      input.setSelectionRange(input.selectionEnd + 1, input.selectionEnd + 1);
    } else replace(start, end, `${space}${value};${text.slice(end).trim() ? '' : '\n'}`);
  };

  const pickColor = (start: number) => {
    const prop = (ctx as Extract<Context, { kind: 'value' }>).prop;
    const now = toHex(opts.sources().initial[prop] ?? '');
    picker.value = /^#[0-9a-f]{6}$/i.test(now) ? now : '#000000';
    picker.oninput = () => {
      const seg = contextAt(input.value, start);
      if (seg?.kind !== 'value') return;
      // Without undo steps: dragging in the picker changes this many times a second.
      input.setRangeText(`${picker.value}${input.value[seg.end] === ';' ? '' : ';'}`, seg.start, seg.end, 'end');
      opts.onChange(input.value, null);
      draw();
    };
    picker.click();
  };

  const accept = (i: number) => {
    const item = items[i];
    const at = ctx;
    if (!item || !at || item.kind === 'info') return;
    closeMenu();
    if (item.kind === 'property' && at.kind === 'property') {
      replace(at.start, at.end, at.hasValue ? item.insert : `${item.insert}: `);
      if (!at.hasValue) openMenu();
    } else if (item.kind === 'token-search') {
      replace(at.start, at.end, item.insert);
      openMenu();
    } else if (item.kind === 'picker') pickColor(at.start);
    else if (canPreview(item)) setValue(at.start, at.end, item.insert);
    else {
      replace(at.start, at.end, '');
      opts.onClass(item.insert, item.kind === 'new-class');
    }
  };

  /** Alt+Up/Down changes the number at the caret, by 10 with Shift. */
  const nudgeNumber = (by: number): boolean => {
    const caret = input.selectionStart;
    const hit = [...input.value.matchAll(/(?<![\w#.-])-?\d*\.?\d+/g)].find((m) => caret >= m.index && caret <= m.index + m[0].length);
    if (!hit) return false;
    const decimals = hit[0].split('.')[1]?.length ?? 0;
    const next = (Number(hit[0]) + by * (decimals ? 0.1 : 1)).toFixed(decimals);
    replace(hit.index, hit.index + hit[0].length, next);
    input.setSelectionRange(hit.index + next.length, hit.index + next.length);
    return true;
  };

  input.addEventListener('input', () => {
    if (editing) return;
    // "/padding " goes straight to its values.
    const now = contextAt(input.value, input.selectionStart);
    const named = now?.kind === 'property' && now.slash && !now.hasValue && /\s$/.test(now.query) ? now.query.trim().toLowerCase() : '';
    if (now && named && (propertyByName.has(named) || named in opts.sources().initial)) {
      replace(now.start, now.end, `${named}: `);
    } else {
      trial = null;
      opts.onChange(input.value, null);
      draw();
    }
    openMenu();
  });
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.altKey) {
      if (step && nudgeNumber(-step * (e.shiftKey ? 10 : 1))) {
        handled();
        closeMenu();
      }
    } else if (menu.hidden && e.key === 'Escape') {
      handled(); // one level at a time, so a stray Escape doesn't lose the edit
      input.blur();
    } else if (menu.hidden) {
      if (e.ctrlKey && e.key === ' ') {
        handled();
        openMenu();
      }
    } else if (step) {
      handled();
      // The first press previews the item already highlighted.
      highlightItem(trial === null && step > 0 && index === 0 && canPreview(items[0]) ? 0 : (index + step + items.length) % items.length, true);
    } else if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
      handled();
      accept(index);
    } else if (e.key === 'Escape') {
      handled(); // closes only the menu
      closeMenu();
    }
  });
  input.addEventListener('keyup', (e) => {
    if (/^(Arrow(Left|Right)|Home|End)$/.test(e.key)) closeMenu();
    draw();
  });
  input.addEventListener('click', () => {
    closeMenu();
    draw();
  });
  input.addEventListener('focus', draw);
  input.addEventListener('blur', () => {
    closeMenu();
    draw();
  });
  menu.addEventListener('mousedown', (e) => e.preventDefault()); // keep typing focus
  menu.addEventListener('mousemove', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('.ce-item');
    if (item && (Number(item.dataset.i) !== index || (trial === null && canPreview(items[index])))) highlightItem(Number(item.dataset.i), true);
  });
  menu.addEventListener('mouseleave', () => setTrial(null));
  menu.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('.ce-item');
    if (item) accept(Number(item.dataset.i));
  });
  draw();

  return {
    focus: () => {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    },
    begin: (trigger) => {
      const end = input.value.length;
      const open = input.value.trimEnd();
      const lead = open && !open.endsWith(';') ? ';\n' : open && !input.value.endsWith('\n') ? '\n' : '';
      replace(end, end, lead + trigger);
      openMenu();
    },
  };
}

export const CSS_EDITOR_CSS = `
  .ce { position: relative; }
  .ce-text {
    margin: 0; padding: 10px 12px; border: 1px solid transparent; font: 12.5px/${LINE}px var(--font-code);
    letter-spacing: 0; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2;
  }
  .ce-clip { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  .ce-paint { min-height: 102px; color: var(--color-code-text); }
  .ce-input {
    display: block; width: 100%; height: 102px; resize: none; overflow: hidden; border-color: var(--color-ink); border-radius: var(--radius-md);
    background: var(--color-ink); color: transparent; caret-color: var(--color-code-text);
  }
  .ce-input::placeholder { color: var(--color-code-text); opacity: .6; }
  .ce-input::selection { background: var(--color-violet); }
  .ce-input:focus-visible { outline: 3px solid var(--color-violet-ring); outline-offset: 1px; }
  .ce-name { color: var(--color-code-name); }
  .ce-value { color: var(--color-code-value); }
  .ce-bad { color: var(--color-code-bad); text-decoration: underline wavy; }
  .ce-picker { position: absolute; left: 12px; bottom: 0; width: 1px; height: 1px; padding: 0; border: 0; opacity: 0; pointer-events: none; }
  .ce-menu {
    position: absolute; left: 8px; right: 8px; z-index: 3; max-height: 232px; overflow-y: auto; padding: 4px;
    background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-lg); box-shadow: var(--shadow-float);
    animation: ce-in 120ms ease-out;
  }
  .ce-menu[hidden] { display: none; }
  @keyframes ce-in { from { opacity: 0; transform: translateY(-3px); } }
  .ce-item { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 4px 8px; border-radius: var(--radius-sm); cursor: pointer; }
  .ce-item.on { background: var(--color-violet-tint); }
  .ce-item strong { flex: none; max-width: 70%; font: 500 12px var(--font-code); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ce-item span { margin-left: auto; font-size: 11.5px; color: var(--color-stone); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ce-item i { width: 14px; height: 14px; flex: none; border: 1px solid var(--color-line); border-radius: var(--radius-sm); }
`;
