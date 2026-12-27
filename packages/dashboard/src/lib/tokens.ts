import { groupTokens, parseTokens, TokenParseError, type RawToken, type Token, type TokenGroup } from '@nudge/shared';

export const GROUPS: { id: TokenGroup; label: string; one: string; /** The CSS property it's mostly used for. */ property: string; text: string }[] = [
  { id: 'color', label: 'Colours', one: 'Colour', property: 'background-color', text: 'text-marker' },
  { id: 'gradient', label: 'Gradients', one: 'Gradient', property: 'background', text: 'text-marker' },
  { id: 'space', label: 'Spacing', one: 'Spacing', property: 'padding', text: 'text-violet-soft' },
  { id: 'font', label: 'Type sizes', one: 'Type size', property: 'font-size', text: 'text-success' },
  { id: 'radius', label: 'Corners', one: 'Corner', property: 'border-radius', text: 'text-foreground' },
  { id: 'shadow', label: 'Shadows', one: 'Shadow', property: 'box-shadow', text: 'text-foreground' },
  { id: 'other', label: 'Other', one: 'Other', property: '', text: 'text-muted-foreground' },
];

export const groupOf = (token: Pick<Token, 'group'>) => GROUPS.find((g) => g.id === token.group)!;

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
