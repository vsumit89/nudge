import { PROPERTY_GROUPS, type Token } from '@nudge/shared';
import { PROPERTIES, propertyByName } from './css-properties';
import type { Context } from './css-text';
import type { MenuIcon } from './menu-icons';
import { toHex } from './page-css';
import { propertiesFor } from './token-property';

export interface Suggestion {
  kind: 'property' | 'value' | 'token' | 'token-search' | 'class' | 'new-class' | 'picker' | 'info';
  /** What gets inserted. */
  insert: string;
  title: string;
  detail: string;
  swatch?: string;
  icon?: MenuIcon;
  /** A second line, under the title. */
  sub?: string;
  /** Shown once above the first suggestion that has it. */
  heading?: string;
}

export interface Sources {
  /** The element's styles before any change. */
  initial: Record<string, string>;
  tokens: Token[];
  colors: string[];
  pageClasses: Map<string, number>;
  ownClasses: string[];
  /** Whether the element holds text of its own. */
  hasText: boolean;
}

const MAX = 40;
const VALID_CLASS = /^-?[A-Za-z_][^\s"'<>{};,\\]*$/; // allows md:px-4 and text-[13px]

const short = (text: string, max = 26) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Lower is better; Infinity means no match. */
function rank(query: string, name: string, words: string): number {
  if (!query) return 0;
  if (name === query) return -1;
  if (name.startsWith(query)) return 0;
  if (words.split(/[\s,]+/).some((w) => w.startsWith(query)) || words.startsWith(query)) return 1;
  if (name.includes(query)) return 2;
  return Infinity;
}

function properties(rawQuery: string, src: Sources): Suggestion[] {
  const query = rawQuery.trim().toLowerCase();
  const basics = PROPERTIES.map((p) => ({ name: p.name, label: p.label, score: rank(query, p.name, `${p.label} ${p.also ?? ''}`.toLowerCase()) }));
  const others = query.length < 2
    ? []
    : Object.keys(src.initial)
        .filter((name) => !propertyByName.has(name) && !name.startsWith('-'))
        .map((name) => ({ name, label: '', score: rank(query, name, '') + 0.5 }));
  const search: Suggestion[] =
    rank(query, 'token', 'design variable') < Infinity
      ? [{ kind: 'token-search', insert: '/token ', title: 'Design token', sub: 'Use a value from your system', detail: '', icon: 'token' }]
      : [];
  const found = [...basics, ...others]
    .filter((p) => p.score < Infinity)
    .sort((a, b) => a.score - b.score)
    .slice(0, MAX)
    .map((p): Suggestion => {
      const group = propertyByName.get(p.name)?.group ?? 'More';
      return {
        kind: 'property',
        insert: p.name,
        title: p.label || p.name,
        sub: p.label && p.name,
        detail: short(toHex(src.initial[p.name] ?? ''), 14), // what it is now
        icon: group,
        heading: query ? undefined : group,
      };
    });
  return [...search, ...found];
}

/** "/token" finds a token by name, value or use, and fills in the property it's for. */
function tokenUses(query: string, src: Sources): Suggestion[] {
  const info = (title: string, detail: string): Suggestion[] => [{ kind: 'info', insert: '', title, detail }];
  if (!src.tokens.length) return info('No design tokens yet', 'Add them in Nudge, under Repos');

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = src.tokens
    .filter((t) => /^[\w-]+$/.test(t.name))
    .flatMap((t) =>
      propertiesFor(t, src.hasText).map((prop, i) => {
        const literal = t.resolved ?? t.value;
        const known = propertyByName.get(prop);
        const text = `${t.name} ${literal} ${prop} ${known?.label ?? ''} ${known?.also ?? ''}`.toLowerCase();
        return { t, prop, literal, matches: words.every((w) => text.includes(w)), order: i * 10 + (words.length && !t.name.toLowerCase().startsWith(words[0]) ? 1 : 0) };
      })
    )
    .filter((u) => u.matches)
    .sort((a, b) => a.order - b.order) // each token's best use first, its other uses after
    .slice(0, MAX);
  if (!found.length) return info('No token matches', '');
  return found.map(({ t, prop, literal }) => ({
    kind: 'token',
    insert: `${prop}: var(--${t.name})`,
    title: t.name,
    detail: `${prop} · ${short(literal, 18)}`,
    swatch: t.group === 'color' || t.group === 'gradient' ? literal : undefined,
  }));
}

function values(ctx: Extract<Context, { kind: 'value' }>, src: Sources): Suggestion[] {
  const known = propertyByName.get(ctx.prop);
  const isColor = known?.color || /color$/.test(ctx.prop);
  // "8px 1" suggests for the "1" and keeps the "8px ".
  const kept = known?.multi && !ctx.query.includes('(') ? ctx.query.slice(0, ctx.query.lastIndexOf(' ') + 1) : '';
  const query = ctx.query.slice(kept.length).toLowerCase();
  const word = query.replace(/^var\(-*/, '').replace(/^--/, '').replace(/\)$/, '');
  const out: Suggestion[] = [];
  const add = (s: Omit<Suggestion, 'kind'>) => {
    if (!out.some((o) => o.insert === s.insert)) out.push({ kind: 'value', ...s });
  };
  const usable = (value: string) => CSS.supports(ctx.prop, value);

  if (query && usable(ctx.query)) add({ insert: ctx.query, title: ctx.query, detail: 'Use this value', swatch: isColor ? ctx.query : undefined });
  else if (/^-?[\d.]+$/.test(query)) {
    for (const unit of ['px', 'rem', '%', 'em']) {
      if (usable(kept + query + unit)) add({ insert: kept + query + unit, title: query + unit, detail: '' });
    }
  }
  if (isColor && !query) out.push({ kind: 'picker', insert: '', title: 'Pick a colour…', detail: 'Opens the colour picker' });
  const groups = [PROPERTY_GROUPS[ctx.prop] ?? (isColor ? 'color' : undefined)];
  if (/^background(-image)?$/.test(ctx.prop)) groups.push('gradient');
  for (const t of src.tokens) {
    const literal = t.resolved ?? t.value;
    if (!groups.includes(t.group) || !`${t.name} ${literal}`.toLowerCase().includes(word)) continue;
    add({ insert: `${kept}var(--${t.name})`, title: t.name, detail: short(literal), heading: 'Design tokens', swatch: isColor ? literal : undefined });
  }
  for (const value of [...(isColor ? src.colors : []), ...(known?.values ?? ['inherit', 'initial', 'unset'])]) {
    if (value.toLowerCase().includes(query)) {
      add({ insert: kept + value, title: value, detail: '', heading: src.colors.includes(value) && isColor ? 'On this page' : 'Values', swatch: isColor ? value : undefined });
    }
  }
  return out.slice(0, MAX);
}

function classes(query: string, src: Sources): Suggestion[] {
  const q = query.toLowerCase();
  const found = [...src.pageClasses]
    .filter(([name]) => name.toLowerCase().includes(q) && !src.ownClasses.includes(name))
    .sort((a, b) => Number(b[0].toLowerCase().startsWith(q)) - Number(a[0].toLowerCase().startsWith(q)))
    .slice(0, MAX)
    .map(([name, n]): Suggestion => ({ kind: 'class', insert: name, title: `.${name}`, detail: n ? `Add · ${n} on this page` : 'Add' }));
  const isNew = VALID_CLASS.test(query) && !src.pageClasses.has(query) && !src.ownClasses.includes(query);
  return isNew ? [...found, { kind: 'new-class', insert: query, title: `.${query}`, detail: 'Create this class' }] : found;
}

export function suggest(ctx: Context | null, src: Sources): Suggestion[] {
  if (!ctx) return [];
  if (ctx.kind === 'property') return properties(ctx.query, src);
  if (ctx.kind === 'class') return classes(ctx.query, src);
  if (ctx.kind === 'token') return tokenUses(ctx.query, src);
  return values(ctx, src);
}
