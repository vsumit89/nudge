/** Reading CSS declarations as someone types them. Positions refer to the original text. */

export interface Segment {
  start: number;
  end: number;
}

export interface Declaration extends Segment {
  name: string;
  value: string;
  /** Where the value starts in the text. */
  valueStart: number;
  valid: boolean;
}

const blankOut = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));

/**
 * One piece per declaration. A forgotten ";" at the end of a line is fine,
 * and ";" inside quotes or brackets doesn't split, so url(data:a;b) stays whole.
 */
export function segments(text: string): Segment[] {
  const css = blankOut(text);
  const out: Segment[] = [];
  let start = 0;
  let depth = 0;
  let quote = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') quote = ''; // CSS strings can't span lines
    if (quote) {
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    const continues = () => /[,:]\s*$/.test(css.slice(start, i)) || /^\s*["']/.test(css.slice(i));
    if (depth === 0 && (ch === ';' || (ch === '\n' && !continues()))) {
      out.push({ start, end: i });
      start = i + 1;
    }
  }
  return [...out, { start, end: css.length }];
}

export function parseDeclarations(text: string): Declaration[] {
  const css = blankOut(text);
  return segments(text).flatMap(({ start, end }) => {
    const raw = css.slice(start, end);
    if (!raw.trim()) return [];
    const from = start + raw.length - raw.trimStart().length;
    const to = start + raw.trimEnd().length;
    const body = css.slice(from, to);
    const colon = body.indexOf(':');
    const typed = body.slice(0, Math.max(colon, 0)).trim();
    const name = typed.startsWith('--') ? typed : typed.toLowerCase();
    const rest = body.slice(colon + 1);
    const value = rest.replace(/!\s*important\s*$/i, '').trim();
    return {
      start: from,
      end: to,
      name,
      value,
      valueStart: from + colon + 1 + rest.length - rest.trimStart().length,
      valid: colon > 0 && value !== '' && !/[{}]/.test(value) && CSS.supports(name, value),
    };
  });
}

export type Context =
  | { kind: 'property'; query: string; slash: boolean; start: number; end: number; hasValue: boolean }
  | { kind: 'class'; query: string; start: number; end: number }
  | { kind: 'token'; query: string; start: number; end: number }
  | { kind: 'value'; prop: string; query: string; start: number; end: number };

/** What the person is typing at the caret, so the menu can help with it. */
export function contextAt(text: string, caret: number): Context | null {
  const seg = segments(text).find((s) => caret >= s.start && caret <= s.end);
  if (!seg) return null;
  const typed = text.slice(seg.start, caret);
  const body = typed.trimStart();
  const start = caret - body.length;
  const end = start + text.slice(start, seg.end).trimEnd().length;
  if (/^\/?\./.test(body)) return { kind: 'class', query: body.replace(/^\/?\./, ''), start, end: Math.max(end, caret) };

  const token = body.match(/^\/tokens?(?:\s+([^:]*))?$/i);
  if (token) return { kind: 'token', query: token[1] ?? '', start, end: Math.max(end, caret) };

  const colon = body.indexOf(':');
  if (colon < 0) {
    const slash = body.startsWith('/');
    const query = body.slice(slash ? 1 : 0);
    if (!slash && !query) return null;
    const word = text.slice(caret).match(/^[\w-]*/)![0].length;
    return { kind: 'property', query, slash, start, end: caret + word, hasValue: /^\s*:/.test(text.slice(caret + word, seg.end)) };
  }
  const afterColon = body.slice(colon + 1);
  const query = afterColon.trimStart();
  return {
    kind: 'value',
    prop: body.slice(0, colon).trim().toLowerCase(),
    query,
    start: caret - query.length,
    end: Math.max(end, caret),
  };
}
