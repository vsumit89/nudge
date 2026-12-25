import { groupTokens, parseTokens, TokenParseError, type RawToken, type Token, type TokenGroup } from '@nudge/shared';

export const GROUPS: { id: TokenGroup; label: string; words: RegExp }[] = [
  { id: 'color', label: 'Colours', words: /^colou?rs?$/i },
  { id: 'gradient', label: 'Gradients', words: /^gradients?$/i },
  { id: 'space', label: 'Spacing', words: /^(space|spacing|gap)$/i },
  { id: 'font', label: 'Type sizes', words: /^(text|font|fs|size)$/i },
  { id: 'radius', label: 'Corners', words: /^(radius|rounded|radii)$/i },
  { id: 'shadow', label: 'Shadows', words: /^(shadow|elevation)s?$/i },
  { id: 'other', label: 'Other', words: /^$/ },
];

const GENERAL = 'General';

/** 'sidebar-text-primary' is in Sidebar, 'color-violet-600' in Violet. */
function familyOf(token: Token): string {
  const parts = token.name.split('-').filter(Boolean);
  const { words } = GROUPS.find((g) => g.id === token.group)!;
  if (parts.length > 1 && words.test(parts[0])) parts.shift(); // it only repeats the group's name
  if (parts.length < 2) return GENERAL;
  const spaced = parts[0].replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced[0].toUpperCase() + spaced.slice(1);
}

/** Tokens that share the start of their name, in file order. Ones on their own go last, together. */
export function inFamilies(tokens: Token[]): [string, Token[]][] {
  const families = new Map<string, Token[]>();
  for (const t of tokens) families.set(familyOf(t), [...(families.get(familyOf(t)) ?? []), t]);
  const general = families.get(GENERAL) ?? [];
  families.delete(GENERAL);
  for (const [name, list] of families) {
    if (list.length > 1) continue;
    general.push(...list);
    families.delete(name);
  }
  return general.length ? [...families, [GENERAL, general]] : [...families];
}

/** The two ways a value can point at another token: {color.ink} and var(--color-ink). */
const pointers = (name: string) => [`{${name.replace(/-/g, '.')}}`, `var(--${name})`];

export function tokensUsing(tokens: RawToken[], name: string): RawToken[] {
  return tokens.filter((t) => pointers(name).includes(t.value));
}

/** Swaps one token for another, and keeps the tokens that point at it working after a rename. */
export function replaceToken(tokens: RawToken[], oldName: string, next: RawToken): RawToken[] {
  const before = pointers(oldName);
  const after = pointers(next.name);
  return tokens.map((t) => {
    if (t.name === oldName) return next;
    const i = before.indexOf(t.value);
    return i < 0 ? t : { ...t, value: after[i] };
  });
}

/** The first of each name: in a CSS file, later ones are usually dark mode. */
export function withoutRepeats(tokens: Token[]): Token[] {
  const seen = new Set<string>();
  return tokens.filter((t) => !seen.has(t.name) && seen.add(t.name));
}

/** Adds a file's tokens. Its values win, and categories people picked by hand stay. */
export function mergeTokens(current: RawToken[], incoming: RawToken[]): RawToken[] {
  const fresh = new Map(incoming.map((t) => [t.name, t]));
  const kept = current.map((t) => {
    const next = fresh.get(t.name);
    fresh.delete(t.name);
    return next ? { ...next, type: next.type ?? t.type } : t;
  });
  return [...kept, ...fresh.values()];
}

export interface TokenImport {
  /** 'colors.json', or '3 files'. */
  label: string;
  kind: 'json' | 'css';
  tokens: Token[];
  /** Names that files disagree on. The last file wins. */
  clashes: string[];
  /** Why a file was left out. */
  problems: string[];
}

/** Reads the picked files as one set, so tokens in one can point at tokens in another. */
export async function readTokenFiles(files: File[]): Promise<TokenImport> {
  const names: string[] = [];
  const clashes = new Set<string>();
  const problems: string[] = [];
  let all: RawToken[] = [];
  let kind: TokenImport['kind'] = 'json';
  for (const file of files) {
    const fileKind = /\.css$/i.test(file.name) ? 'css' : 'json';
    try {
      const tokens = withoutRepeats(parseTokens(await file.text(), fileKind));
      const before = new Map(all.map((t) => [t.name, t.value]));
      for (const t of tokens) if (before.has(t.name) && before.get(t.name) !== t.value) clashes.add(t.name);
      all = mergeTokens(all, tokens);
      names.push(file.name);
      kind = fileKind;
    } catch (err) {
      problems.push(`${file.name}: ${err instanceof TokenParseError ? err.message : 'Could not read this file.'}`);
    }
  }
  const label = names.length === 1 ? names[0] : `${names.length} files`;
  return { label, kind, tokens: groupTokens(all), clashes: [...clashes], problems };
}

export function downloadFile(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
