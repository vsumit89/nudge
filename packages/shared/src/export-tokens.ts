// Write tokens back out as a file. Reading the file again gives the same names, values and groups.
import type { Token, TokenGroup } from './parse-tokens.js';

/** The $type that puts a token in each group (see TYPE_GROUPS in parse-tokens.ts). */
export const GROUP_TYPES: Record<TokenGroup, string> = {
  color: 'color', gradient: 'gradient', shadow: 'shadow', space: 'spacing', radius: 'borderRadius', font: 'fontSize', other: 'other',
};

/** Words that mean something else in a tokens file, so they can't be a group of their own. */
const RESERVED = /^(\$.*|type|value|description)$/;

type Tree = Map<string, Tree | Token>;

/** W3C design tokens JSON: 'color-ink' becomes { color: { ink: { $value } } }. */
export function exportJson(tokens: Token[]): string {
  const names = new Set(tokens.map((t) => t.name));
  const root: Tree = new Map();
  for (const token of tokens) {
    // Split at each '-', except where that would put tokens inside another token ('text' and 'text-sm').
    const path: string[] = [];
    let key = '';
    const parts = token.name.split('-');
    parts.forEach((part, i) => {
      key = i === 0 ? part : key === '' && path.length ? part : `${key}-${part}`;
      const next = parts[i + 1];
      const isToken = names.has(parts.slice(0, i + 1).join('-'));
      if (next === undefined || (!isToken && !RESERVED.test(next))) {
        path.push(key);
        key = '';
      }
    });
    let at = root;
    for (const step of path.slice(0, -1)) {
      if (!at.has(step)) at.set(step, new Map());
      at = at.get(step) as Tree;
    }
    at.set(path[path.length - 1], token);
  }

  const write = (tree: Tree): Record<string, unknown> =>
    Object.fromEntries(
      [...tree].map(([key, node]) => [
        key,
        node instanceof Map ? write(node) : { $value: jsonValue(node.value), $type: node.type ?? GROUP_TYPES[node.group] },
      ])
    );
  return `${JSON.stringify(write(root), null, 2)}\n`;
}

/** Shadows and other compound values were an object in the file they came from; aliases are written {a.b}. */
function jsonValue(value: string): unknown {
  const alias = value.match(/^var\(--([\w-]+)\)$/);
  if (alias) return `{${alias[1].replace(/-/g, '.')}}`;
  if (!/^[{[]"/.test(value)) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

const cssName = (name: string) => name.replace(/[^\w-]+/g, '-');

/** CSS variables in one :root block. */
export function exportCss(tokens: Token[]): string {
  const byPath = new Map(tokens.map((t) => [t.name.replace(/-/g, '.'), t.name]));
  const lines = tokens.map((t) => {
    const alias = t.value.match(/^\{([^}"]+)\}$/);
    const target = alias && byPath.get(alias[1]);
    const value = target ? `var(--${cssName(target)})` : t.value;
    return /[{};]/.test(value)
      ? `  /* --${cssName(t.name)} is left out: its value can't be written in CSS. */`
      : `  --${cssName(t.name)}: ${value};`;
  });
  return `:root {\n${lines.join('\n')}\n}\n`;
}
