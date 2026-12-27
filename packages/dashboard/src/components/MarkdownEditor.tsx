import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Token } from '@nudge/shared';
import { pieces, type Piece } from '@/lib/markdown';
import { slashItems, type SlashItem } from '@/lib/slash-blocks';
import { cn } from '@/lib/utils';
import { SlashMenu } from './SlashMenu';

/** The box you type in and the coloured text over it must wrap the same way, so they share this. */
const TEXT = 'm-0 min-h-[420px] w-full whitespace-pre-wrap break-words px-[18px] pb-16 pt-4 font-mono text-sm leading-[26px] tracking-normal';
const LINE = 26;

const COLOURS: Record<Piece['kind'], string> = {
  text: '',
  heading: 'font-semibold text-violet-soft',
  mark: 'text-violet-text',
  bold: 'font-semibold',
  italic: 'italic',
  strike: 'text-muted-foreground line-through',
  code: 'bg-violet-tint text-violet-soft',
  link: 'text-violet-text underline decoration-violet-line underline-offset-4',
  url: 'text-violet-text underline decoration-violet-line underline-offset-4',
  quote: 'text-muted-foreground',
  fenced: 'text-muted-foreground',
};

/** Writes markdown. "/" lists what can be added, and Enter carries on a list. */
export function MarkdownEditor({
  value,
  onChange,
  tokens,
  label,
  placeholder,
  readOnly,
}: {
  value: string;
  onChange: (next: string) => void;
  tokens: Token[];
  label: string;
  placeholder: string;
  readOnly?: boolean;
}) {
  const menuId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const paint = useRef<HTMLPreElement>(null);
  const [menu, setMenu] = useState<{ start: number; end: number; items: SlashItem[] } | null>(null);
  const [top, setTop] = useState(0);
  const [active, setActive] = useState(0);

  // Grows with its text, so the page scrolls rather than the box.
  useLayoutEffect(() => {
    const fit = () => {
      if (input.current && paint.current) input.current.style.height = `${paint.current.offsetHeight}px`;
    };
    fit();
    const watch = new ResizeObserver(fit); // the panel gets narrower, or the font arrives
    watch.observe(paint.current!);
    return () => watch.disconnect();
  }, [value]);

  /** Where the line at this place in the text ends. Long lines wrap, so it has to be measured. */
  const bottomOf = (at: number): number => {
    const walker = document.createTreeWalker(paint.current!, NodeFilter.SHOW_TEXT);
    let left = at;
    let node = walker.nextNode() as Text | null;
    while (node && left > node.length) {
      left -= node.length;
      node = walker.nextNode() as Text | null;
    }
    if (!node || !left) return LINE + 16;
    const range = document.createRange();
    range.setStart(node, left - 1);
    range.setEnd(node, left);
    const rects = range.getClientRects();
    return rects[rects.length - 1].bottom - paint.current!.getBoundingClientRect().top;
  };

  // Measured once the new text is on the page, and before it's shown.
  useLayoutEffect(() => {
    if (menu) setTop(bottomOf(menu.end) + 6);
  }, [menu]);

  /** Opens the menu when the caret is right after "/words", outside a code block. */
  const look = () => {
    const box = input.current!;
    const caret = box.selectionStart;
    const before = box.value.slice(0, caret);
    const slash = caret === box.selectionEnd ? before.match(/(?:^|\s)(\/([\w-][\w -]*)?)$/) : null;
    const inCode = (before.match(/^\s*(```|~~~)/gm) ?? []).length % 2 === 1;
    const items = slash && !inCode ? slashItems((slash[2] ?? '').trim(), tokens) : [];
    if (!slash || !items.length) return setMenu(null);
    setActive(0);
    setMenu({ start: caret - slash[1].length, end: caret, items });
  };

  /** Replaces text the way typing would, so undo keeps working. */
  const replace = (start: number, end: number, text: string, caret = start + text.length, selectTo = caret) => {
    const box = input.current!;
    box.focus();
    box.setSelectionRange(start, end);
    if (!document.execCommand(text ? 'insertText' : 'delete', false, text)) {
      box.setRangeText(text, start, end, 'end');
      onChange(box.value);
    }
    box.setSelectionRange(caret, selectTo);
  };

  const pick = (item: SlashItem) => {
    if (!menu) return;
    const { value: text } = input.current!;
    const lineStart = text.lastIndexOf('\n', menu.start - 1) + 1;
    const own = item.inline || !text.slice(lineStart, menu.start).trim();
    const start = own && !item.inline ? lineStart : menu.start;
    const insert = (own ? '' : '\n') + item.insert;
    const caret = insert.indexOf('‸');
    setMenu(null);
    replace(start, menu.end, insert.replace('‸', ''), start + (caret < 0 ? insert.length : caret));
    setMenu(null); // inserting counts as typing, which looks again
  };

  /** Enter on a list line starts the next item; on an empty item it ends the list. */
  const carryOn = (): boolean => {
    const box = input.current!;
    const caret = box.selectionStart;
    if (caret !== box.selectionEnd) return false;
    const lineStart = box.value.lastIndexOf('\n', caret - 1) + 1;
    const item = box.value.slice(lineStart, caret).match(/^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?(.*)$/);
    if (!item) return false;
    const [, indent, bullet, number, dot, space, task, rest] = item;
    // The empty line matters: without it, what's typed next would still belong to the last item.
    if (!rest.trim()) replace(lineStart, caret, '\n');
    else replace(caret, caret, `\n${indent}${bullet ?? `${Number(number) + 1}${dot}`}${space}${task ? '[ ] ' : ''}`);
    return true;
  };

  /** Puts marks around the selection, or takes them off. */
  const wrap = (mark: string) => {
    const { selectionStart: from, selectionEnd: to, value: text } = input.current!;
    const n = mark.length;
    if (text.slice(from - n, from) === mark && text.slice(to, to + n) === mark) replace(from - n, to + n, text.slice(from, to), from - n, to - n);
    else replace(from, to, mark + text.slice(from, to) + mark, from + n, to + n);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || readOnly) return;
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const plain = !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (menu && step && plain) {
      e.preventDefault();
      setActive((active + step + menu.items.length) % menu.items.length);
    } else if (menu && plain && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault();
      pick(menu.items[active]);
    } else if (menu && e.key === 'Escape') {
      e.preventDefault();
      setMenu(null);
    } else if (e.key === 'Enter' && plain) {
      if (carryOn()) e.preventDefault();
    } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === 'b' || e.key === 'i')) {
      e.preventDefault();
      wrap(e.key === 'b' ? '**' : '*');
    }
  };

  return (
    <div className="relative">
      <textarea
        ref={input}
        value={value}
        readOnly={readOnly}
        onChange={(e) => {
          onChange(e.target.value);
          look();
        }}
        onKeyDown={onKeyDown}
        onClick={() => setMenu(null)}
        onBlur={() => setMenu(null)}
        onKeyUp={(e) => /^(Arrow(Left|Right)|Home|End)$/.test(e.key) && setMenu(null)}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={menu !== null}
        aria-controls={menuId}
        aria-activedescendant={menu ? `${menuId}-${active}` : undefined}
        placeholder={placeholder}
        spellCheck={false}
        className={cn(
          TEXT,
          'block resize-none overflow-hidden border-0 bg-transparent text-transparent caret-foreground outline-none selection:bg-primary placeholder:text-faint focus-visible:shadow-[inset_2px_0_0_var(--color-violet-text)]'
        )}
      />
      <pre ref={paint} aria-hidden="true" className={cn(TEXT, 'pointer-events-none absolute inset-x-0 top-0 text-foreground')}>
        {pieces(value).map((p, i) => (
          <span key={i} className={COLOURS[p.kind]}>
            {p.text}
          </span>
        ))}
        {'\n'}
      </pre>
      {menu && <SlashMenu id={menuId} items={menu.items} active={active} top={top} onHover={setActive} onPick={pick} />}
    </div>
  );
}
