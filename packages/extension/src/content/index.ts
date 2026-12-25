import type { NotePayload, Token } from '@nudge/shared';
import { mountCssEditor, type Trigger } from './css-editor';
import {
  EDIT_CSS,
  editChanges,
  editPanelHtml,
  previewRule,
  refreshEditPanel,
  snapshotStyles,
  type EditState,
} from './edit-panel';
import { pageClasses, pageColors } from './page-css';
import { GATE_CSS, gateHtml, type Gate } from './gate';
import { escapeHtml, REVIEW_CSS, reviewHtml } from './review';
import { MARKED, placeOf, shortSource } from './source';

type Mode = 'select' | 'box' | 'edit';

interface LocalNote {
  id: string;
  kind: 'element' | 'box' | 'edit';
  el: HTMLElement;
  text: string;
  box?: { x: number; y: number; w: number; h: number };
  /** Set for 'edit' notes. Its preview stays on the page until the note is sent or removed. */
  edit?: EditState;
}

const HOST_ID = 'nudge-extension-root';
const PREVIEW_STYLE_ID = 'nudge-preview-styles';
const ALLOWLIST_STYLES = ['padding', 'font-size', 'color', 'background-color', 'border-radius', 'font-weight', 'line-height', 'text-align'];

/** What to call an element: its given name, or its tag and words, like: button “Upgrade plan”. */
function getName(el: HTMLElement): string {
  const given = el.getAttribute('data-nudge-name') || el.getAttribute('data-name');
  if (given) return given;
  const tag = el.tagName.toLowerCase();
  const words = (el.innerText ?? '').trim().replace(/\s+/g, ' ');
  return words && words.length <= 40 ? `${tag} “${words}”` : tag;
}

function getAllowlistedStyles(el: HTMLElement): Record<string, string> {
  const cs = getComputedStyle(el);
  const out: Record<string, string> = {};
  for (const prop of ALLOWLIST_STYLES) {
    out[prop] = cs.getPropertyValue(prop);
  }
  return out;
}

function getSelector(el: HTMLElement): string {
  if (el.id) return `#${el.id}`;
  const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
  return `${el.tagName.toLowerCase()}${cls}`;
}

function buildOverlayCss(): string {
  return `
    :host {
      all: initial;
      --color-violet: #5338E8;
      --color-violet-dark: #3B22C4;
      --color-violet-tint: #EFEBFF;
      --color-violet-ring: #8B78FF;
      --color-marker: #FFD43B;
      --color-marker-tint: #FFF4C7;
      --color-ink: #17181C;
      --color-stone: #5E616B;
      --color-line: #DCD8CF;
      --color-paper: #F7F5F0;
      --color-surface: #FFFFFF;
      --color-success: #0B6B4A;
      --color-success-tint: #E5F5EE;
      --color-danger: #A3271B;
      --color-danger-tint: #FDECEA;
      --color-code-text: #F7F5F0;
      --color-code-name: #B9ACFF;
      --color-code-value: #FFE48A;
      --color-code-bad: #FF9A8F;
      --color-google-blue: #4285F4;
      --color-google-green: #34A853;
      --color-google-yellow: #FBBC05;
      --color-google-red: #EA4335;
      --font-display: 'Bricolage Grotesque', Inter, sans-serif;
      --font-ui: Inter, system-ui, sans-serif;
      --font-code: 'JetBrains Mono', ui-monospace, monospace;
      --radius-sm: 3px;
      --radius-md: 4px;
      --radius-lg: 6px;
      --radius-xl: 8px;
      --radius-pin: 50% 50% 50% 4px;
      --shadow-float: 0 12px 32px rgba(0, 0, 0, .35);
      font-family: var(--font-ui);
      color: var(--color-ink);
    }
    * { box-sizing: border-box; }
    button { font-family: inherit; cursor: pointer; transition: transform 120ms ease, background 120ms ease; }
    button:active { transform: scale(0.97); }
    .layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483640; }
    .hov { position: fixed; border: 2px dashed var(--color-violet-ring); border-radius: var(--radius-md); pointer-events: none; }
    .hov-tag {
      position: fixed; background: var(--color-violet-ring); color: var(--color-surface);
      font: 11px var(--font-code); padding: 2px 7px; border-radius: var(--radius-sm); white-space: nowrap;
    }
    .ring { position: fixed; border: 3px solid var(--color-violet-ring); border-radius: var(--radius-md); pointer-events: none; }
    .bx { position: fixed; background: rgba(255, 212, 59, 0.16); border: 2px solid var(--color-marker); border-radius: var(--radius-md); pointer-events: none; }
    .pin {
      position: fixed; width: 26px; height: 26px; border-radius: var(--radius-pin);
      display: flex; align-items: center; justify-content: center;
      font-size: 12px; font-weight: 700; box-shadow: 0 2px 6px rgba(0,0,0,.3); pointer-events: none;
    }
    .pin.el { background: var(--color-violet); color: var(--color-surface); }
    .pin.bx-pin { background: var(--color-marker); color: var(--color-ink); }
    .toolbar {
      position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
      display: flex; align-items: center; gap: 4px; padding: 6px;
      background: var(--color-surface); border-radius: var(--radius-md);
      box-shadow: var(--shadow-float); pointer-events: auto; z-index: 2147483645;
      transition: transform 220ms cubic-bezier(.2,.8,.2,1), opacity 180ms ease;
    }
    /* Centred in the space left of the edit panel, so it stays reachable. */
    .toolbar.beside { left: calc((100vw - 388px) / 2); }
    @media (max-width: 940px) { .toolbar.beside { display: none; } }
    .toolbar.hide { opacity: 0; transform: translate(-50%, 36px); pointer-events: none; }
    .brand { display: flex; align-items: center; gap: 7px; font-family: var(--font-display); font-weight: 700; font-size: 18px; padding: 0 10px; }
    .mark { width: 18px; height: 18px; border-radius: var(--radius-pin); background: var(--color-violet); display: inline-flex; align-items: center; justify-content: center; }
    .mark i { width: 6px; height: 6px; border-radius: 50%; background: var(--color-marker); display: block; }
    .tb {
      height: 40px; min-width: 40px; padding: 0 12px; border: 0; border-radius: var(--radius-md);
      background: transparent; color: var(--color-ink); font-size: 13px; font-weight: 500;
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    }
    .tb.active { background: var(--color-violet-tint); color: var(--color-violet); font-weight: 600; }
    .divider { width: 1px; height: 22px; background: var(--color-line); margin: 0 4px; }
    .count { font-size: 13px; color: var(--color-stone); padding: 0 8px; white-space: nowrap; }
    .send-btn {
      height: 40px; padding: 0 18px; border: 0; border-radius: var(--radius-md);
      background: var(--color-violet); color: var(--color-surface); font-size: 14px; font-weight: 600;
    }
    .send-btn:hover { background: var(--color-violet-dark); }
    .pop {
      position: fixed; width: 370px; max-width: calc(100vw - 24px);
      background: var(--color-surface); border-radius: var(--radius-lg); box-shadow: var(--shadow-float);
      pointer-events: auto; overflow: hidden; z-index: 2147483646;
    }
    .pop-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--color-paper); }
    .chip {
      margin-left: auto; font: 11px var(--font-code); color: var(--color-violet);
      background: var(--color-violet-tint); padding: 3px 8px; border-radius: var(--radius-md);
      max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .pop textarea {
      width: calc(100% - 28px); margin: 10px 14px; min-height: 76px; padding: 10px 12px;
      border: 1.5px solid var(--color-violet-ring); border-radius: var(--radius-md);
      font: 15px/1.45 var(--font-ui); color: var(--color-ink); resize: vertical;
    }
    .pop-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 0 14px 14px; }
    .btn-ghost { height: 36px; padding: 0 14px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-stone); font-size: 13px; }
    .btn-ink { height: 36px; padding: 0 16px; border: 0; border-radius: var(--radius-md); background: var(--color-ink); color: var(--color-surface); font-size: 13px; font-weight: 600; }
    .edit-panel {
      position: fixed; top: 16px; right: 16px; bottom: 16px; width: 372px; max-width: calc(100vw - 32px);
      background: var(--color-surface); border-radius: var(--radius-xl); box-shadow: var(--shadow-float);
      pointer-events: auto; display: flex; flex-direction: column; overflow: hidden; z-index: 2147483646;
    }
    .ep-head { padding: 15px 18px; border-bottom: 1px solid var(--color-paper); display: flex; flex-direction: column; gap: 5px; }
    .ep-body { flex: 1; overflow-y: auto; padding: 12px 18px; display: flex; flex-direction: column; gap: 12px; }
    .ep-lbl { font-size: 12px; font-weight: 600; color: var(--color-stone); }
    .ep-input {
      width: 100%; height: 38px; border: 1px solid var(--color-line); border-radius: var(--radius-md);
      padding: 0 12px; font: 13.5px var(--font-ui); color: var(--color-ink);
    }
    .ep-changes { border: 1px solid var(--color-paper); border-radius: var(--radius-md); overflow: hidden; font: 11.5px/1.6 var(--font-code); }
    .ep-ch-row { padding: 4px 10px; border-bottom: 1px solid var(--color-paper); display: flex; gap: 6px; flex-wrap: wrap; }
    .ep-foot { padding: 12px 18px; border-top: 1px solid var(--color-paper); background: var(--color-paper); display: flex; gap: 8px; }
    .toast {
      position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
      background: var(--color-surface); color: var(--color-ink); border-radius: var(--radius-md);
      padding: 9px 18px; font-size: 13.5px; font-weight: 500; box-shadow: var(--shadow-float);
      z-index: 2147483647; opacity: 0; transition: opacity 180ms ease; pointer-events: none;
    }
    .toast.show { opacity: 1; }
    ${REVIEW_CSS}
    ${EDIT_CSS}
    ${GATE_CSS}
  `;
}

if (!document.getElementById(HOST_ID)) {
  const host = document.createElement('div');
  host.id = HOST_ID;
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = buildOverlayCss();
  shadow.appendChild(styleEl);

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="layer" id="hl"></div>
    <div class="layer" id="marks"></div>
    <div id="popwrap"></div>
    <div id="editwrap"></div>
    <dialog class="review" id="review" aria-labelledby="rv-title"></dialog>
    <div class="toast" id="toast"></div>
    <div id="gatewrap"></div>
    <div class="toolbar hide" id="toolbar">
      <span class="brand"><span class="mark"><i></i></span>nudge</span>
      <button class="tb active" id="m-sel" type="button" aria-label="Select element">Note</button>
      <button class="tb" id="m-box" type="button" aria-label="Draw box">Box</button>
      <button class="tb" id="m-edit" type="button" aria-label="Direct edit mode">Edit</button>
      <span class="divider"></span>
      <span class="count" id="note-cnt">0 notes</span>
      <button class="send-btn" id="send-btn" type="button">Review and send</button>
      <button class="icon-btn" id="close-btn" type="button" aria-label="Close Nudge" title="Close Nudge and use the page (Alt+N)">×</button>
    </div>
  `;
  shadow.appendChild(root);

  const $ = (id: string) => shadow.getElementById(id)!;
  let active = false;
  let mode: Mode = 'select';
  let notes: LocalNote[] = [];
  let noteSeq = 0;
  let repoId = '';
  let contextProblem = '';
  let tokens: Token[] = [];
  let pending: { el: HTMLElement; kind: 'element' | 'box'; box?: { x: number; y: number; w: number; h: number } } | null = null;
  let drag: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let editState: EditState | null = null;

  const flash = (msg: string) => {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    window.setTimeout(() => t.classList.remove('show'), 2200);
  };

  /** Sends a message to the extension's background script. */
  const ask = (msg: object, reply: (res: any) => void) => {
    try {
      chrome.runtime.sendMessage(msg, (res) => reply(chrome.runtime.lastError ? null : res));
    } catch {
      flash('Nudge was updated. Refresh this page to use it.');
    }
  };

  let gate: Gate | null = null; // shown instead of the tools while the person can't use them
  let opening = false;

  const showGate = (next: Gate | null) => {
    gate = next;
    $('gatewrap').innerHTML = next ? gateHtml(next, notes.length) : '';
    if (!next) return;
    $('gate-close').addEventListener('click', () => showGate(null));
    $('gate-go').addEventListener('click', () => ask({ type: next === 'signed_out' ? 'NUDGE_SIGN_IN' : 'NUDGE_OPEN_SETUP' }, () => {}));
    $('gate-go').focus();
  };

  /** Checks that the person is signed in, which repo this page belongs to, and its tokens. */
  const loadContext = () => {
    const labelled = document.querySelector(MARKED) !== null;
    ask({ type: 'NUDGE_GET_CONTEXT', pageUrl: location.href, labelled }, (res) => {
      if (!active && !opening) return; // closed while we waited
      if (res?.gate) {
        opening = false;
        if (active) hide();
        if (gate !== res.gate) showGate(res.gate);
        return;
      }
      if (res?.ok) {
        repoId = res.resolved?.repo?.id ?? '';
        contextProblem = repoId ? '' : "This page isn't connected to a repo in Nudge yet. Add its URL under Repos.";
        if (Array.isArray(res.tokens)) tokens = res.tokens;
      } else {
        contextProblem = res?.error || 'Could not reach the Nudge API.';
      }
      if (!opening) return;
      opening = false;
      showGate(null);
      active = true;
      $('toolbar').classList.remove('hide');
      drawMarks();
      applyPreviews();
      flash(
        contextProblem ||
          (labelled
            ? 'Nudge is on · Press Esc to close panels'
            : 'This page has no source labels, so the agent must guess the file. See Repos in Nudge.')
      );
    });
  };

  const open = () => {
    if (active) return;
    opening = true;
    loadContext();
  };

  /** Puts the tools away and shows the real page. Notes are kept. */
  const hide = () => {
    active = false;
    $('toolbar').classList.add('hide');
    $('hl').innerHTML = '';
    closePopover();
    keepEdit();
    review.close();
    drawMarks();
    applyPreviews();
  };

  const close = () => {
    opening = false;
    showGate(null);
    if (!active) return;
    closeEditPanel(); // changes that weren't kept are dropped
    hide();
    flash(notes.length ? 'Nudge is closed, your notes are kept · Alt+N to reopen' : 'Nudge is closed · Alt+N to reopen');
  };

  const setMode = (next: Mode) => {
    mode = next;
    $('m-sel').classList.toggle('active', next === 'select');
    $('m-box').classList.toggle('active', next === 'box');
    $('m-edit').classList.toggle('active', next === 'edit');
    $('hl').innerHTML = '';
    if (next !== 'edit') closeEditPanel();
  };

  $('m-sel').addEventListener('click', () => setMode('select'));
  $('m-box').addEventListener('click', () => setMode('box'));
  $('m-edit').addEventListener('click', () => setMode('edit'));
  $('close-btn').addEventListener('click', close);

  const drawMarks = () => {
    if (!active) {
      $('marks').innerHTML = '';
      return;
    }
    $('note-cnt').textContent = notes.length === 1 ? '1 note' : `${notes.length} notes`;
    const html = notes
      .map((n, i) => {
        if (n.kind === 'box' && n.box) {
          return `<div class="bx" style="left:${n.box.x}px;top:${n.box.y}px;width:${n.box.w}px;height:${n.box.h}px"></div>
                  <div class="pin bx-pin" style="left:${n.box.x + n.box.w - 10}px;top:${n.box.y - 16}px">${i + 1}</div>`;
        }
        const r = n.el.getBoundingClientRect();
        return `<div class="ring" style="left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px"></div>
                <div class="pin el" style="left:${r.right - 8}px;top:${r.top - 18}px">${i + 1}</div>`;
      })
      .join('');
    $('marks').innerHTML = html;
  };

  const closePopover = () => {
    pending = null;
    $('popwrap').innerHTML = '';
  };

  const openPopover = (el: HTMLElement, kind: 'element' | 'box', box?: { x: number; y: number; w: number; h: number }) => {
    pending = { el, kind, box };
    const r = box ?? { x: el.getBoundingClientRect().left, y: el.getBoundingClientRect().top, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height };
    const left = Math.max(12, Math.min(r.x, window.innerWidth - 384));
    const top = Math.max(16, Math.min(r.y + r.h + 14, window.innerHeight - 250));
    const { source } = placeOf(el);
    $('popwrap').innerHTML = `
      <div class="pop" style="left:${left}px;top:${top}px">
        <div class="pop-head">
          <span class="pin ${kind === 'box' ? 'bx-pin' : 'el'}" style="position:static;width:24px;height:24px">${notes.length + 1}</span>
          <strong style="font-size:14px">${escapeHtml(getName(el))}</strong>
          <span class="chip" title="${escapeHtml(source)}">${escapeHtml(shortSource(source))}</span>
        </div>
        <textarea id="pop-ta" placeholder="What should change?"></textarea>
        <div class="pop-foot">
          <button class="btn-ghost" id="pop-cancel" type="button">Cancel</button>
          <button class="btn-ink" id="pop-add" type="button">Add note</button>
        </div>
      </div>`;
    const ta = shadow.getElementById('pop-ta') as HTMLTextAreaElement;
    ta.focus();
    shadow.getElementById('pop-cancel')!.addEventListener('click', closePopover);
    shadow.getElementById('pop-add')!.addEventListener('click', () => {
      const text = ta.value.trim();
      if (!text || !pending) return;
      notes.push({ id: `n_${++noteSeq}`, kind: pending.kind, el: pending.el, text, box: pending.box });
      closePopover();
      drawMarks();
    });
  };

  // Classes a preview added or took away, so the page can be put back.
  const classPreviews = new Map<HTMLElement, { added: string[]; removed: string[] }>();
  // Text shown by a preview, with what the page had, so it can be put back.
  const textPreviews = new Map<Text, { original: string; shown: string }>();

  /** Makes the page show every kept edit plus the one being made. Pass false to show the real page. */
  const applyPreviews = (show = active) => {
    document.querySelectorAll('[data-nudge-edit]').forEach((node) => node.removeAttribute('data-nudge-edit'));
    for (const [node, t] of textPreviews) {
      // If the app has since changed the text itself, its version wins.
      if (node.data === t.shown) node.data = t.original;
    }
    textPreviews.clear();
    for (const [el, c] of classPreviews) {
      el.classList.remove(...c.added);
      el.classList.add(...c.removed);
    }
    classPreviews.clear();

    const current = editState;
    const edits = show ? notes.flatMap((n) => (n.edit && n.edit.id !== current?.id ? [n.edit] : [])) : [];
    if (show && current) edits.push(current);
    for (const edit of edits) {
      edit.el.setAttribute('data-nudge-edit', edit.id);
      const added = edit.classes.filter((c) => !edit.initialClasses.includes(c));
      const removed = edit.initialClasses.filter((c) => !edit.classes.includes(c));
      if (added.length || removed.length) {
        classPreviews.set(edit.el, { added, removed });
        edit.el.classList.add(...added);
        edit.el.classList.remove(...removed);
      }
      const node = edit.el.firstChild;
      if (edit.initialText !== null && edit.text !== edit.initialText && node instanceof Text) {
        textPreviews.set(node, { original: node.data, shown: edit.text });
        node.data = edit.text;
      }
    }

    let styleTag = document.getElementById(PREVIEW_STYLE_ID);
    if (!edits.length) {
      styleTag?.remove();
      return;
    }
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = PREVIEW_STYLE_ID;
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = edits.map((e) => previewRule(e, tokens)).join('\n');
  };

  /** Closes the panel. Changes that weren't kept are dropped. */
  const closeEditPanel = () => {
    $('editwrap').innerHTML = '';
    $('toolbar').classList.remove('beside');
    if (!editState) return;
    editState = null;
    applyPreviews();
  };

  /** Turns the open edit into a note (or updates the note it came from). False if nothing changed. */
  const keepEdit = (): boolean => {
    if (!editState) return false;
    const edit = { ...editState, trial: null };
    const existing = notes.findIndex((n) => n.id === edit.id);
    const changed = editChanges(edit, tokens).length > 0;
    if (changed) {
      const note: LocalNote = { id: edit.id, kind: 'edit', el: edit.el, text: edit.note, edit };
      if (existing >= 0) notes[existing] = note;
      else notes.push(note);
    } else if (existing >= 0) {
      notes.splice(existing, 1);
    }
    closeEditPanel();
    drawMarks();
    return changed;
  };

  const updateEdit = () => {
    if (!editState) return;
    refreshEditPanel(shadow, editState, tokens, knownClasses);
    applyPreviews();
    drawMarks();
  };

  // Read once when an element is picked: scanning the page on every key would be slow.
  let knownClasses = new Map<string, number>();
  let knownColors: string[] = [];

  const renderEditPanel = () => {
    if (!editState) return;
    const st = editState;
    $('editwrap').innerHTML = editPanelHtml(st, getName(st.el));
    const panel = $('editwrap').firstElementChild as HTMLElement;
    $('toolbar').classList.add('beside');

    const editor = mountCssEditor($('ep-editor'), {
      value: st.css,
      sources: () => ({ initial: st.initial, tokens, colors: knownColors, pageClasses: knownClasses, ownClasses: st.classes, hasText: st.initialText !== null }),
      onChange: (css, trial) => {
        Object.assign(st, { css, trial });
        updateEdit();
      },
      onClass: (name, isNew) => {
        st.classes.push(name);
        if (isNew) st.target = { scope: 'class', className: name }; // what's typed next defines it
        updateEdit();
      },
    });
    panel.addEventListener('click', (e) => {
      const { begin, scope, class: className, unclass } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
      if (begin) return editor.begin(begin as Trigger);
      if (scope) st.target = { scope: scope as 'instance' | 'component' };
      else if (className) st.target = { scope: 'class', className };
      else if (unclass) {
        st.classes = st.classes.filter((c) => c !== unclass);
        if (st.target.scope === 'class' && st.target.className === unclass) st.target = { scope: 'instance' };
      } else return;
      updateEdit();
      editor.focus();
    });
    const onInput = (id: string, set: (value: string) => void) =>
      shadow.getElementById(id)?.addEventListener('input', (e) => {
        set((e.target as HTMLInputElement | HTMLTextAreaElement).value);
        updateEdit();
      });
    onInput('ep-text', (v) => (st.text = v));
    onInput('ep-note', (v) => (st.note = v));

    $('ep-close').addEventListener('click', closeEditPanel);
    $('ep-reset').addEventListener('click', () => {
      Object.assign(st, { css: '', trial: null, classes: [...st.initialClasses], target: { scope: 'instance' }, text: st.initialText ?? '', note: '' });
      renderEditPanel();
      updateEdit();
    });
    $('ep-keep').addEventListener('click', () => {
      flash(keepEdit() ? 'Change kept · Click another element to edit it' : 'Nothing changed on that element.');
    });
    $('ep-send').addEventListener('click', () => {
      if (!editChanges(st, tokens).length) {
        flash('Change something first.');
        return;
      }
      keepEdit();
      openReview();
    });
    refreshEditPanel(shadow, st, tokens, knownClasses);
    editor.focus();
  };

  const openEditPanel = (el: HTMLElement) => {
    if (editState?.el === el) return;
    keepEdit(); // moving to another element keeps the work on this one
    applyPreviews(false); // read the real page, not our previews of it
    knownClasses = pageClasses();
    knownColors = pageColors();
    const kept = notes.find((n) => n.edit?.el === el)?.edit;
    if (kept) {
      editState = { ...kept, classes: [...kept.classes] }; // a copy, so closing can discard
    } else {
      const only = el.childNodes.length === 1 ? el.firstChild : null;
      const initialText = only instanceof Text ? only.data.trim() : null;
      editState = {
        id: `n_${++noteSeq}`,
        el,
        target: { scope: 'instance' },
        initial: snapshotStyles(el),
        initialText,
        initialClasses: Array.from(el.classList),
        classes: Array.from(el.classList),
        css: '',
        trial: null,
        text: initialText ?? '',
        note: '',
      };
    }
    renderEditPanel();
    updateEdit();
  };

  const review = $('review') as HTMLDialogElement;

  const renderReview = (problem = contextProblem) => {
    const items = notes.map((n) => ({
      id: n.id,
      kind: n.kind,
      name: getName(n.el),
      source: placeOf(n.el, n.edit?.target.scope === 'component').source,
      text: n.text,
      target: n.edit?.target,
      changes: n.edit && editChanges(n.edit, tokens),
    }));
    review.innerHTML = reviewHtml(items, { repo: repoId, page: location.pathname, problem });
    review.querySelectorAll<HTMLTextAreaElement>('[data-note]').forEach((ta) =>
      ta.addEventListener('input', () => {
        const note = notes.find((n) => n.id === ta.dataset.note);
        if (note) note.text = ta.value;
        if (note?.edit) note.edit.note = ta.value;
      })
    );
    review.querySelectorAll<HTMLElement>('[data-remove]').forEach((btn) =>
      btn.addEventListener('click', () => {
        notes = notes.filter((n) => n.id !== btn.dataset.remove);
        applyPreviews();
        drawMarks();
        if (notes.length) renderReview();
        else review.close();
      })
    );
    $('rv-back').addEventListener('click', () => review.close());
    $('rv-send').addEventListener('click', () => {
      const empty = notes.findIndex((n) => n.kind !== 'edit' && !n.text.trim());
      if (empty >= 0) return renderReview(`Change ${empty + 1} is empty. Describe it or remove it.`);
      submitAllNotes();
    });
  };

  /** The only way to send: people confirm the full list first. */
  const openReview = () => {
    if (!notes.length && !(editState && editChanges(editState, tokens).length)) {
      flash('Add a note or an edit first.');
      return;
    }
    closePopover();
    keepEdit();
    renderReview();
    if (!review.open) review.showModal();
    $('rv-send').focus();
  };

  let sending = false;
  const submitAllNotes = async () => {
    if (sending) return;
    const buildSha = document.querySelector('meta[name="nudge-build-sha"]')?.getAttribute('content') || 'unknown';
    const env = document.querySelector('meta[name="nudge-env"]')?.getAttribute('content') || 'staging';

    const payloadNotes: NotePayload[] = notes.map((n) => {
      const r = n.el.getBoundingClientRect();
      const element = {
        ...placeOf(n.el, n.edit?.target.scope === 'component'),
        component: n.el.getAttribute('data-nudge-component') || undefined,
        selector: getSelector(n.el),
        tag: n.el.tagName.toLowerCase(),
        text: (n.el.textContent || '').trim().slice(0, 200),
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
        styles: getAllowlistedStyles(n.el),
      };
      if (n.edit) {
        return {
          kind: 'edit',
          element,
          ...n.edit.target,
          changes: editChanges(n.edit, tokens),
          text: n.text.trim() || undefined,
        };
      }
      if (n.kind === 'box' && n.box) {
        return {
          kind: 'box',
          text: n.text.trim(),
          box: n.box,
          elementsInside: [{ source: element.source, tag: element.tag }],
        };
      }
      return { kind: 'element', text: n.text.trim(), element };
    });

    const payload = {
      repo: repoId,
      pageUrl: location.href,
      build: { sha: buildSha, env },
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: window.devicePixelRatio || 1,
        theme: 'dark' as const,
      },
      notes: payloadNotes,
    };

    // The screenshot is taken while sending: show the real page, without the dialog or previews.
    sending = true;
    applyPreviews(false);
    review.close();
    flash('Sending…');
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

    ask({ type: 'NUDGE_SUBMIT_REQUEST', payload }, (res) => {
      sending = false;
      if (res?.gate) {
        hide(); // nothing was sent, and the notes stay
        showGate(res.gate);
      } else if (res?.ok) {
        flash(`Sent to agent · Request #${res.requestNumber}`);
        notes = [];
        drawMarks();
        applyPreviews();
      } else {
        applyPreviews();
        // Nothing was sent: bring the list back so no work is lost.
        renderReview(res?.error || 'Could not reach the Nudge API.');
        if (!review.open) review.showModal();
      }
    });
  };

  $('send-btn').addEventListener('click', openReview);

  /** An icon counts as one thing. Notes snap to the nearest labelled element; edits can target any element at all. */
  const pickTarget = (target: HTMLElement): HTMLElement => {
    const svg = target instanceof SVGElement ? target.closest('svg') : null;
    const el = (svg as unknown as HTMLElement | null) ?? target;
    return mode === 'edit' ? el : (el.closest<HTMLElement>(MARKED) ?? el);
  };

  // Keep typing in Nudge from triggering the page's own keyboard shortcuts.
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && !e.altKey) e.stopPropagation();
  });

  // Host page event capture (only while Nudge is active)
  document.addEventListener(
    'mousemove',
    (e) => {
      if (!active || pending || mode === 'box') return;
      const target = e.target as HTMLElement | null;
      if (!target || target.id === HOST_ID || host.contains(target)) return;
      const el = pickTarget(target);
      const r = el.getBoundingClientRect();
      $('hl').innerHTML = `
        <div class="hov" style="left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px"></div>
        <div class="hov-tag" style="left:${r.left - 4}px;top:${Math.max(4, r.top - 26)}px">${escapeHtml(el.tagName.toLowerCase())} · ${escapeHtml(shortSource(placeOf(el).source))}</div>`;
    },
    true
  );

  document.addEventListener(
    'click',
    (e) => {
      if (!active) return;
      const target = e.target as HTMLElement | null;
      if (!target || target.id === HOST_ID || host.contains(target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (pending || mode === 'box') return;
      const el = pickTarget(target);
      $('hl').innerHTML = '';
      if (mode === 'edit') openEditPanel(el);
      else openPopover(el, 'element');
    },
    true
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!active || mode !== 'box' || pending) return;
      const target = e.target as HTMLElement | null;
      if (!target || target.id === HOST_ID || host.contains(target)) return;
      e.preventDefault();
      drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
    },
    true
  );

  document.addEventListener(
    'pointermove',
    (e) => {
      if (!drag) return;
      drag.x1 = e.clientX;
      drag.y1 = e.clientY;
      const x = Math.min(drag.x0, drag.x1);
      const y = Math.min(drag.y0, drag.y1);
      const w = Math.abs(drag.x1 - drag.x0);
      const h = Math.abs(drag.y1 - drag.y0);
      $('hl').innerHTML = `<div class="bx" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`;
    },
    true
  );

  document.addEventListener(
    'pointerup',
    () => {
      if (!drag) return;
      const box = {
        x: Math.min(drag.x0, drag.x1),
        y: Math.min(drag.y0, drag.y1),
        w: Math.abs(drag.x1 - drag.x0),
        h: Math.abs(drag.y1 - drag.y0),
      };
      drag = null;
      $('hl').innerHTML = '';
      if (box.w < 12 || box.h < 12) return;
      const centerEl = document.elementFromPoint(box.x + box.w / 2, box.y + box.h / 2) as HTMLElement | null;
      const el = centerEl?.closest<HTMLElement>(MARKED) || centerEl || document.body;
      openPopover(el, 'box', box);
    },
    true
  );

  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'n' || e.key === 'N' || e.code === 'KeyN')) {
      e.preventDefault();
      if (active || opening || gate) close();
      else open();
    } else if (e.key === 'Escape') {
      showGate(null);
      closePopover();
      closeEditPanel();
    }
  });

  // People sign in or change tokens in the dashboard, then come back to this tab.
  window.addEventListener('focus', () => {
    if (gate) open();
    else if (active) loadContext();
  });
  window.addEventListener('scroll', drawMarks, { passive: true });
  window.addEventListener('resize', drawMarks);

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'NUDGE_TOGGLE') {
        if (msg.force ?? !(active || gate)) open();
        else close();
      } else if (msg.type === 'NUDGE_SIGNED_IN') {
        open();
      }
    });
  }
}
