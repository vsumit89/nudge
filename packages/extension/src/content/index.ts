import type { NotePayload, ResolveRepoResponse, Token } from '@nudge/shared';
import { filesBehind } from '@nudge/shared';
import TOKENS_CSS from '../../../shared/tokens/nudge.tokens.css';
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
import { FONT_CSS, loadFonts } from './fonts';
import { pageClasses, pageColors } from './page-css';
import { GATE_CSS, gateHtml, type Gate } from './gate';
import { filesHtml, escapeHtml, REVIEW_CSS, reviewHtml } from './review';
import { type InnerElement, placesInside, MARKED, placeOf, shortSource } from './source';

/** What the background script answers. Which of these are there depends on the message. */
interface Reply {
  waits?: boolean; // sent, but someone has to approve it first
  ok: boolean;
  error?: string;
  gate?: Gate;
  resolved?: ResolveRepoResponse;
  tokens?: Token[];
  requestNumber?: number;
  seesFiles?: boolean; // a Reviewer or Admin
}

type Mode = 'select' | 'box' | 'edit';

interface LocalNote {
  id: string;
  kind: 'element' | 'box' | 'edit';
  el: HTMLElement;
  text: string;
  box?: { x: number; y: number; w: number; h: number };
  inside?: InnerElement[]; // what a box covered when it was drawn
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
    ${TOKENS_CSS.replace(':root', ':host')}
    :host {
      all: initial;
      color-scheme: dark;
      --color-google-blue: #4285F4;
      --color-google-green: #34A853;
      --color-google-yellow: #FBBC05;
      --color-google-red: #EA4335;
      ${FONT_CSS}
      font-family: var(--font-ui);
      color: var(--color-ink);
    }
    * { box-sizing: border-box; }
    button { font-family: inherit; cursor: pointer; transition: transform 120ms ease, background 120ms ease; }
    button:active { transform: scale(0.97); }
    /* A square panel with a mark in each corner. */
    .panel { background: var(--color-surface); border: 1px solid var(--color-line); box-shadow: var(--shadow-float); }
    .panel::after {
      --mark: linear-gradient(var(--color-ink), var(--color-ink));
      content: ''; position: absolute; inset: 0; pointer-events: none; background-repeat: no-repeat;
      background-image: var(--mark), var(--mark), var(--mark), var(--mark);
      background-position: 0 0, 100% 0, 0 100%, 100% 100%; background-size: 5px 5px;
    }
    .layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483640; }
    .hov { position: fixed; border: 2px dashed var(--color-violet-text); pointer-events: none; }
    .hov-tag {
      position: fixed; background: var(--color-violet); color: var(--color-on-violet);
      font: 12px var(--font-code); padding: 3px 7px; white-space: nowrap;
    }
    .ring { position: fixed; border: 2px solid var(--color-violet); outline: 1px solid var(--color-violet-text); pointer-events: none; }
    .bx { position: fixed; background: color-mix(in srgb, var(--color-marker) 16%, transparent); border: 2px solid var(--color-marker); pointer-events: none; }
    .pin {
      position: fixed; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center;
      font: 600 12px var(--font-code); box-shadow: 0 2px 6px rgba(0,0,0,.3); pointer-events: none;
    }
    .pin.el { background: var(--color-violet); color: var(--color-on-violet); }
    .pin.bx-pin { background: var(--color-marker); color: var(--color-on-marker); }
    .toolbar {
      position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
      display: flex; align-items: center; gap: 14px; padding: 8px 8px 8px 16px;
      pointer-events: auto; z-index: 2147483645;
      transition: transform 220ms cubic-bezier(.2,.8,.2,1), opacity 180ms ease;
    }
    /* Centred in the space left of the edit panel, so it stays reachable. */
    .toolbar.beside { left: calc((100vw - 416px) / 2); }
    /* No room beside it: the panel ends above the toolbar instead. */
    @media (max-width: 960px) { .toolbar.beside { left: 50%; } .edit-panel.panel { bottom: 92px; } }
    @media (max-width: 600px) { .toolbar { gap: 10px; padding-left: 10px; } }
    .toolbar.hide { opacity: 0; transform: translate(-50%, 36px); pointer-events: none; visibility: hidden; transition: transform 220ms, opacity 180ms, visibility 0s 220ms; }
    .brand { display: flex; align-items: center; gap: 8px; font: 600 15px var(--font-code); letter-spacing: .04em; text-transform: uppercase; padding-right: 6px; }
    .mark { width: 14px; height: 14px; flex: none; border-radius: var(--radius-pin); background: var(--color-violet); }
    .modes { display: flex; gap: 4px; }
    .tb { height: 36px; min-width: 44px; padding: 0 12px; border: 0; background: transparent; color: var(--color-stone); font: 14px var(--font-ui); }
    .tb:hover { background: var(--color-raised); color: var(--color-ink); }
    .tb.active { background: var(--color-raised); color: var(--color-ink); box-shadow: inset 0 -2px 0 var(--color-violet-text); }
    .count { font-size: 13px; color: var(--color-stone); white-space: nowrap; }
    .count:empty { display: none; }
    /* Sits on a hard edge, and pushes down onto it. */
    .send-btn {
      height: 36px; padding: 0 16px; border: 0; margin-right: 3px; background: var(--color-violet); color: var(--color-on-violet);
      font: 600 13px var(--font-code); box-shadow: var(--shadow-press-sm); white-space: nowrap;
    }
    .send-btn:hover { background: var(--color-violet-dark); }
    .send-btn:active:not(:disabled) { transform: translate(3px, 3px); box-shadow: none; }
    .pop {
      position: fixed; width: 370px; max-width: calc(100vw - 24px);
      pointer-events: auto; z-index: 2147483646;
    }
    :host(:not([data-files])) :is(.src, .files, #ep-src) { display: none; }
    .pop .files { padding: 10px 14px 0; }
    .pop-head { display: flex; align-items: center; gap: 10px; padding: 11px 14px; border-bottom: 1px solid var(--color-line-soft); }
    .pop-head strong { font-size: 14px; font-weight: 500; }
    .chip {
      margin-left: auto; font: 11.5px var(--font-code); color: var(--color-violet-soft);
      background: var(--color-violet-tint); padding: 3px 8px;
      max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .pop textarea {
      display: block; width: 100%; margin: 0; min-height: 84px; padding: 14px 16px; border: 0; outline: 0; background: transparent;
      font: 15px/1.45 var(--font-ui); color: var(--color-ink); resize: vertical;
    }
    textarea::placeholder, input::placeholder { color: var(--color-faint); opacity: 1; }
    .pop-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 0 14px 14px; }
    .btn-ghost { height: 36px; padding: 0 12px; border: 0; background: transparent; color: var(--color-stone); font: 13px var(--font-code); }
    .btn-ghost:hover { background: var(--color-raised); color: var(--color-ink); }
    .btn-ink { height: 36px; padding: 0 16px; border: 0; background: var(--color-ink); color: var(--color-paper); font: 600 13px var(--font-code); }
    .btn-ink:hover { background: color-mix(in srgb, var(--color-ink) 85%, var(--color-paper)); }
    .rv-text:hover { border-color: var(--color-stone); }
    .ep-changes { border: 1px solid var(--color-line); font: 12px/1.6 var(--font-code); }
    .ep-ch-row { padding: 5px 10px; border-bottom: 1px solid var(--color-line-row); display: flex; gap: 6px; flex-wrap: wrap; overflow-wrap: anywhere; }
    .ep-ch-row:last-child { border-bottom: 0; }
    .ep-ch-row strong { font-weight: 400; }
    .toast {
      position: fixed; top: 18px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px;
      background: var(--color-surface); color: var(--color-ink); border: 1px solid var(--color-line); max-width: calc(100vw - 32px);
      padding: 9px 16px; font: 13px/1.5 var(--font-code); box-shadow: var(--shadow-float);
      z-index: 2147483647; opacity: 0; transition: opacity 180ms ease; pointer-events: none;
    }
    .toast.show { opacity: 1; }
    @media (min-width: 961px) { :has(> .toolbar.beside) > .toast { left: calc((100vw - 416px) / 2); max-width: calc(100vw - 448px); } }
    /* Blocks that light up one after another while we wait. */
    .wait { display: none; gap: 2px; flex: none; }
    .toast.busy .wait { display: flex; }
    .wait i { width: 7px; height: 12px; background: var(--color-violet-text); animation: wait 1s steps(1) infinite; }
    .wait i:nth-child(2) { animation-delay: .12s; } .wait i:nth-child(3) { animation-delay: .24s; } .wait i:nth-child(4) { animation-delay: .36s; }
    @keyframes wait { 0% { opacity: 1; } 50% { opacity: .2; } }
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
    <dialog class="review panel" id="review" aria-labelledby="rv-title"></dialog>
    <div class="toast" id="toast" role="status"><span class="wait" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span id="toast-text"></span></div>
    <div id="gatewrap"></div>
    <div class="toolbar panel hide" id="toolbar">
      <span class="mark" title="Nudge"></span>
      <span class="modes" role="group" aria-label="Tool">
      <button class="tb active" id="m-sel" type="button" aria-label="Select element">Note</button>
      <button class="tb" id="m-box" type="button" aria-label="Draw box">Box</button>
      <button class="tb" id="m-edit" type="button" aria-label="Direct edit mode">Edit</button>
      </span>
      <span class="count" id="note-cnt"></span>
      <button class="send-btn" id="send-btn" type="button" aria-label="Review and send">Review</button>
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
  let pending: {
    el: HTMLElement;
    kind: 'element' | 'box';
    box?: { x: number; y: number; w: number; h: number };
    inside?: InnerElement[];
  } | null = null;
  let drag: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let editState: EditState | null = null;

  let toastTimer = 0;
  /** Shows a message for a moment. A busy one stays, with moving blocks, until the next message. */
  const flash = (msg: string, busy = false) => {
    const t = $('toast');
    $('toast-text').textContent = msg;
    t.classList.toggle('busy', busy);
    t.classList.add('show');
    window.clearTimeout(toastTimer);
    if (!busy) toastTimer = window.setTimeout(endFlash, 2200);
  };
  const endFlash = () => $('toast').classList.remove('show');

  /** Sends a message to the extension's background script. The reply is null when it couldn't answer. */
  const ask = (msg: object, reply: (res: Reply | null) => void) => {
    try {
      chrome.runtime.sendMessage(msg, (res) => reply(chrome.runtime.lastError ? null : res));
    } catch {
      opening = false;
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
        endFlash();
        if (active) hide();
        if (gate !== res.gate) showGate(res.gate);
        return;
      }
      if (res?.ok) {
        repoId = res.resolved?.repo?.id ?? '';
        contextProblem = repoId ? '' : "This page isn't connected to a repo in Nudge yet. Add its URL under Repos.";
        if (Array.isArray(res.tokens)) tokens = res.tokens;
        // Files are always sent to the agent. Requesters just don't have to look at them.
        host.toggleAttribute('data-files', res.seesFiles === true);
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
    flash('Opening Nudge…', true);
    loadFonts();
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
    endFlash();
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
    $('note-cnt').textContent = notes.length ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` : '';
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
    pending = { el, kind, box, inside: box && placesInside(box, el) };
    const r = box ?? { x: el.getBoundingClientRect().left, y: el.getBoundingClientRect().top, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height };
    const left = Math.max(12, Math.min(r.x, window.innerWidth - 384));
    const top = Math.max(16, Math.min(r.y + r.h + 14, window.innerHeight - 250));
    const { source } = placeOf(el);
    const files = filesBehind(pending.inside ?? []);
    $('popwrap').innerHTML = `
      <div class="pop panel" style="left:${left}px;top:${top}px">
        <div class="pop-head">
          <span class="pin ${kind === 'box' ? 'bx-pin' : 'el'}" style="position:static;width:24px;height:24px">${notes.length + 1}</span>
          <strong>${kind === 'box' ? 'Everything in this box' : escapeHtml(getName(el))}</strong>
          ${kind === 'box' ? '' : `<span class="chip src" title="${escapeHtml(source)}">${escapeHtml(shortSource(source))}</span>`}
        </div>
        ${kind === 'box' ? filesHtml(files) : ''}
        <textarea id="pop-ta" placeholder="What should change?"></textarea>
        <div class="pop-foot">
          <button class="btn-ghost" id="pop-cancel" type="button">Cancel</button>
          <button class="btn-ink" id="pop-add" type="button">Add note</button>
        </div>
      </div>`;
    // A long list of files makes it taller: keep all of it on the screen.
    const pop = $('popwrap').firstElementChild as HTMLElement;
    pop.style.top = `${Math.max(16, Math.min(top, window.innerHeight - pop.offsetHeight - 16))}px`;
    const ta = shadow.getElementById('pop-ta') as HTMLTextAreaElement;
    ta.focus();
    shadow.getElementById('pop-cancel')!.addEventListener('click', closePopover);
    shadow.getElementById('pop-add')!.addEventListener('click', () => {
      const text = ta.value.trim();
      if (!text || !pending) return;
      notes.push({ id: `n_${++noteSeq}`, kind: pending.kind, el: pending.el, text, box: pending.box, inside: pending.inside });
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
    const pick = $('ep-target') as HTMLDetailsElement;
    pick.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !pick.open) return;
      e.stopPropagation(); // closes only the list
      pick.open = false;
      pick.querySelector('summary')!.focus();
    });
    panel.addEventListener('click', (e) => {
      if (!pick.contains(e.target as Node)) pick.open = false;
      const { begin, scope, class: className, unclass } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
      if (begin) return editor.begin(begin as Trigger);
      if (scope) st.target = { scope: scope as 'instance' | 'component' };
      else if (className) st.target = { scope: 'class', className };
      else if (unclass) {
        st.classes = st.classes.filter((c) => c !== unclass);
        if (st.target.scope === 'class' && st.target.className === unclass) st.target = { scope: 'instance' };
      } else return;
      pick.open = false;
      updateEdit();
      editor.focus();
    });
    const onInput = (id: string, set: (value: string) => void) =>
      shadow.getElementById(id)?.addEventListener('input', (e) => {
        set((e.target as HTMLInputElement | HTMLTextAreaElement).value);
        updateEdit();
      });
    onInput('ep-text', (v) => (st.text = v));
    shadow.getElementById('ep-text')?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault(); // like a page title: Enter goes on to the page
      editor.focus();
    });
    onInput('ep-note', (v) => (st.note = v));

    $('ep-close').addEventListener('click', closeEditPanel);
    $('ep-reset').addEventListener('click', () => {
      Object.assign(st, { css: '', trial: null, classes: [...st.initialClasses], target: { scope: 'instance' }, text: st.initialText ?? '', note: '' });
      renderEditPanel();
      updateEdit();
    });
    $('ep-keep').addEventListener('click', () => {
      if (keepEdit()) flash('Change kept · Click another element to edit it');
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
      name: n.kind === 'box' ? 'Everything in this box' : getName(n.el),
      source: placeOf(n.el, n.edit?.target.scope === 'component').source,
      files: n.kind === 'box' ? filesBehind(n.inside ?? []) : undefined,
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
          elementsInside: n.inside ?? [],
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
    flash('Sending…', true);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

    ask({ type: 'NUDGE_SUBMIT_REQUEST', payload }, (res) => {
      sending = false;
      if (res?.gate) {
        endFlash();
        hide(); // nothing was sent, and the notes stay
        showGate(res.gate);
      } else if (res?.ok) {
        flash(res.waits ? `Request #${res.requestNumber} sent · waiting for approval` : `Sent to agent · Request #${res.requestNumber}`);
        notes = [];
        drawMarks();
        applyPreviews();
      } else {
        endFlash();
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
        <div class="hov-tag" style="left:${r.left - 4}px;top:${Math.max(4, r.top - 26)}px">${escapeHtml(el.tagName.toLowerCase())}<span class="src"> · ${escapeHtml(shortSource(placeOf(el).source))}</span></div>`;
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
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      reply(true); // so the popup knows this page has Nudge
      if (msg.type === 'NUDGE_TOGGLE') {
        if (msg.force ?? !(active || gate)) open();
        else close();
      } else if (msg.type === 'NUDGE_SIGNED_IN') {
        open();
      }
    });
  }
}
