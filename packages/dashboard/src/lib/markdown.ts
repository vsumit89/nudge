// Just enough markdown for an AGENTS.md: no HTML is ever produced, so a file from a repo can't run anything.

/** Bold, italic, strikethrough, code and links, as they appear inside a line. */
const INLINE =
  /(`[^`\n]+`)|(\*\*(?=\S)[^\n]+?\*\*)|(~~(?=\S)[^\n]+?~~)|(\*(?=[^\s*])[^*\n]+\*|(?<![\w])_(?=[^\s_])[^_\n]+_(?!\w))|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s)>\]]+)/g;
const KINDS = ['code', 'bold', 'strike', 'italic', 'link', 'url'] as const;

export interface Inline {
  kind: 'text' | (typeof KINDS)[number];
  text: string;
}

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    out.push({ kind: KINDS[m.slice(1).findIndex((g) => g !== undefined)], text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

const FENCE = /^\s*(```+|~~~+)\s*([\w-]*)/;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?:\[([ xX])\]\s+)?(.*)$/;
const TABLE_LINE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Colours for the Markdown view. Joined back together, the pieces are exactly the text. */
export interface Piece {
  kind: Inline['kind'] | 'heading' | 'mark' | 'quote' | 'fenced';
  text: string;
}

export function pieces(text: string): Piece[] {
  let fence = '';
  return text.split('\n').flatMap((line, i, all): Piece[] => {
    const end = i < all.length - 1 ? '\n' : '';
    const mark = line.match(FENCE)?.[1];
    if (fence || mark) {
      if (!fence) fence = mark!;
      else if (mark?.startsWith(fence)) fence = '';
      return [{ kind: 'fenced', text: line + end }];
    }
    const lead = line.match(/^#{1,6}\s/)?.[0];
    if (lead) return [{ kind: 'mark', text: lead }, { kind: 'heading', text: line.slice(lead.length) + end }];
    if (RULE.test(line)) return [{ kind: 'mark', text: line + end }];
    if (/^\s*>/.test(line)) return [{ kind: 'quote', text: line + end }];
    const item = line.match(ITEM);
    const start = item ? line.length - item[5].length : 0;
    return [...(start ? [{ kind: 'mark' as const, text: line.slice(0, start) }] : []), ...inline(line.slice(start) + end)];
  });
}

export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'rule' }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'list'; start: number | null; items: { checked: boolean | null; blocks: Block[] }[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const indentOf = (line: string) => line.length - line.trimStart().length;
const startsBlock = (line: string) =>
  FENCE.test(line) || HEADING.test(line) || RULE.test(line) || ITEM.test(line) || /^\s*>/.test(line);

export function parseMarkdown(text: string): Block[] {
  return parse(text.replace(/<!--[\s\S]*?-->/g, '').replace(/\t/g, '    ').split('\n'));
}

function parse(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(FENCE);
    const heading = line.match(HEADING);
    if (!line.trim()) i++;
    else if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) body.push(lines[i].slice(Math.min(indentOf(line), indentOf(lines[i]))));
      i++;
      out.push({ kind: 'code', text: body.join('\n') });
    } else if (heading) {
      out.push({ kind: 'heading', level: heading[1].length, text: heading[2] });
      i++;
    } else if (RULE.test(line)) {
      out.push({ kind: 'rule' });
      i++;
    } else if (/^\s*>/.test(line)) {
      const body: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s*>\s?/, ''));
      out.push({ kind: 'quote', blocks: parse(body) });
    } else if (line.includes('|') && lines[i + 1]?.includes('-') && lines[i + 1].includes('|') && TABLE_LINE.test(lines[i + 1])) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
      out.push({ kind: 'table', head, rows });
    } else if (ITEM.test(line)) {
      const first = line.match(ITEM)!;
      const base = first[1].length;
      const ordered = /\d/.test(first[2]);
      const list: Extract<Block, { kind: 'list' }> = { kind: 'list', start: ordered ? Number.parseInt(first[2], 10) : null, items: [] };
      while (i < lines.length) {
        const item = lines[i].match(ITEM);
        if (!item || RULE.test(lines[i]) || item[1].length > base + 1 || item[1].length < base || /\d/.test(item[2]) !== ordered) break;
        const inside = base + item[2].length + 1; // how far its own lines are indented
        const body = [item[5]];
        for (i++; i < lines.length; i++) {
          const next = lines[i];
          if (!next.trim()) {
            const after = lines.slice(i).find((l) => l.trim());
            if (!after || indentOf(after) < inside) break;
            body.push('');
          } else if (indentOf(next) >= Math.min(inside, base + 2)) body.push(next.slice(Math.min(inside, indentOf(next))));
          else if (!startsBlock(next) && lines[i - 1].trim()) body.push(next); // a wrapped line
          else break;
        }
        list.items.push({ checked: item[4] === undefined ? null : item[4] !== ' ', blocks: parse(body) });
        // Items may have empty lines between them.
        let next = i;
        while (next < lines.length && !lines[next].trim()) next++;
        const more = lines[next]?.match(ITEM);
        if (more && more[1].length <= base + 1 && more[1].length >= base) i = next;
      }
      out.push(list);
    } else {
      const body = [line.trim()];
      for (i++; i < lines.length && lines[i].trim() && !startsBlock(lines[i]); i++) body.push(lines[i].trim());
      out.push({ kind: 'text', text: body.join(' ') });
    }
  }
  return out;
}
