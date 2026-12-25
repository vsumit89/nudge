// Parse a design tokens file (JSON or CSS variables) into one flat, grouped list.
// Same rules as the "Design tokens upload" screen. Use it in the API (on upload)
// and in the extension (to build the edit panel and match computed values).

export type TokenGroup = 'space' | 'font' | 'color' | 'radius' | 'shadow' | 'gradient' | 'other';

export interface Token {
  name: string;          // 'space-3' (JSON path joined by '-') or CSS name without '--'
  value: string;         // raw value as written, e.g. '12px', '#5338E8', '{color.violet}'
  type?: string;         // $type from the JSON file, inherited from parent groups
  group: TokenGroup;
  aliasOf?: string;      // 'color.violet' when value is '{color.violet}'
  resolved?: string;     // alias followed to a literal value
  unresolved?: boolean;  // alias points to a missing token or loops; kept in 'other'
}

/** The parts people write; the rest is worked out by groupTokens. */
export type RawToken = Pick<Token, 'name' | 'value' | 'type'>;

export class TokenParseError extends Error {}

/** Which token group each CSS property draws from in the edit panel. */
export const PROPERTY_GROUPS: Record<string, TokenGroup> = {
  padding: 'space', 'padding-top': 'space', 'padding-right': 'space', 'padding-bottom': 'space', 'padding-left': 'space',
  margin: 'space', gap: 'space', 'row-gap': 'space', 'column-gap': 'space',
  'font-size': 'font',
  color: 'color', 'background-color': 'color', 'border-color': 'color',
  'border-radius': 'radius',
  'box-shadow': 'shadow',
};

/** $type values that settle the group: the W3C names, and the ones Tokens Studio exports. */
const TYPE_GROUPS: Record<string, TokenGroup> = {
  color: 'color', gradient: 'gradient', shadow: 'shadow', boxshadow: 'shadow', spacing: 'space', borderradius: 'radius',
  fontsize: 'font', fontsizes: 'font', fontfamily: 'other', fontweight: 'other', other: 'other',
};

export function guessGroup(name: string, type: string | undefined, value: string): TokenGroup {
  const n = name.toLowerCase();
  const t = (type ?? '').toLowerCase();
  const v = value.trim().toLowerCase();
  if (Object.hasOwn(TYPE_GROUPS, t)) return TYPE_GROUPS[t]; // what the file says beats any guess
  const isDimension = /^-?[\d.]+(px|rem|em)$/.test(v);
  const isColor = /^(#|rgb|hsl)/.test(v);
  if (/^[a-z-]*gradient\(/.test(v)) return 'gradient';
  if (/family|weight/.test(n)) return 'other';
  if (/(^|[-.])(color|colour|bg|fg)([-.]|$)/.test(n)) return 'color';
  // 'text-lg' is a size, but 'text-primary' is a colour.
  if (/(^|[-.])(text|font|fs)([-.]|$)/.test(n)) return isDimension ? 'font' : isColor ? 'color' : 'other';
  if (/shadow|elevation/.test(n)) return 'shadow';
  if (/radius|rounded|corner/.test(n)) return 'radius';
  if (/(^|[-.])(space|spacing|gap|gutter|inset)([-.]|$)/.test(n)) return isDimension ? 'space' : 'other';
  return isColor ? 'color' : 'other';
}

/** W3C design tokens / Style Dictionary / Tokens Studio JSON, or a flat { name: value } object. */
export function parseJsonTokens(text: string): Token[] {
  let root: unknown;
  try { root = JSON.parse(text); } catch { throw new TokenParseError('That file is not valid JSON. Check for a missing comma or bracket.'); }
  const out: RawToken[] = [];
  const walk = (node: unknown, path: string[], type?: string) => {
    if (node === null || typeof node !== 'object') {
      if (path.length) out.push({ name: path.join('-'), value: String(node), type });
      return;
    }
    const obj = node as Record<string, unknown>;
    const t = (obj.$type as string) ?? (typeof obj.type === 'string' ? obj.type : undefined) ?? type;
    if ('$value' in obj || ('value' in obj && typeof obj.value !== 'object')) {
      const v = obj.$value ?? obj.value;
      out.push({ name: path.join('-'), value: typeof v === 'object' ? JSON.stringify(v) : String(v), type: t });
      return;
    }
    for (const [k, child] of Object.entries(obj)) {
      if (k.startsWith('$') || k === 'type' || k === 'description') continue;
      walk(child, [...path, k], t);
    }
  };
  walk(root, []);
  if (!out.length) throw new TokenParseError('No tokens found in that JSON. Use $value entries or a flat name: value list.');
  return groupTokens(out);
}

/** A CSS file with custom properties: --space-3: 12px; */
export function parseCssTokens(text: string): Token[] {
  const out: RawToken[] = [];
  const re = /--([\w-]+)\s*:\s*([^;]+);/g;
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '');   // drop comments first
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) out.push({ name: m[1], value: m[2].trim() });
  if (!out.length) throw new TokenParseError('No CSS variables found. Expect lines like --space-3: 12px;');
  return groupTokens(out);
}

export const MAX_TOKEN_FILE_BYTES = 1_000_000;

export function parseTokens(text: string, kind: 'json' | 'css'): Token[] {
  if (new TextEncoder().encode(text).length > MAX_TOKEN_FILE_BYTES) throw new TokenParseError('Token files must be under 1 MB.');
  return kind === 'json' ? parseJsonTokens(text) : parseCssTokens(text);
}

/** Works out each token's group, and what its alias stands for. Call it again after changing any token. */
export function groupTokens(raw: RawToken[]): Token[] {
  const byPath = new Map(raw.map(t => [t.name.replace(/-/g, '.'), t]));
  const byName = new Map(raw.map(t => [t.name, t]));
  const resolve = (value: string, depth = 0): string => {
    const json = value.match(/^\{([^}]+)\}$/);          // {color.violet}
    const css = value.match(/^var\(--([\w-]+)\)$/);     // var(--color-violet)
    const target = json ? byPath.get(json[1]) : css ? byName.get(css[1]) : undefined;
    return target && depth < 10 ? resolve(target.value, depth + 1) : value;
  };
  const isAlias = (v: string) => /^\{[^}]+\}$|^var\(--[\w-]+\)$/.test(v);
  return raw.map(t => {
    const resolved = resolve(t.value);
    const alias = t.value.match(/^\{([^}]+)\}$/)?.[1] ?? t.value.match(/^var\(--([\w-]+)\)$/)?.[1];
    if (alias && isAlias(resolved)) return { ...t, group: 'other' as const, aliasOf: alias, resolved, unresolved: true };
    return { ...t, group: guessGroup(t.name, t.type, resolved), ...(alias ? { aliasOf: alias, resolved } : {}) };
  });
}

/** Match a computed CSS value back to a token in the right group, e.g. ('padding', '12px') -> 'space-3'. */
export function matchToken(tokens: Token[], property: string, computed: string, rootFontPx = 16): Token | undefined {
  const group = PROPERTY_GROUPS[property];
  if (!group) return undefined;
  const norm = (v: string): string => {
    const s = v.trim().toLowerCase();
    const rem = s.match(/^(-?[\d.]+)r?em$/);   // em treated like rem: fine for tokens defined at root
    if (rem) return `${Math.round(parseFloat(rem[1]) * rootFontPx * 2) / 2}px`;
    const px = s.match(/^(-?[\d.]+)px$/);
    if (px) return `${Math.round(parseFloat(px[1]) * 2) / 2}px`;
    const hex8 = s.match(/^#([0-9a-f]{6})ff$/);
    if (hex8) return norm('#' + hex8[1]);
    const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (hex) {   // computed styles report colours as rgb(), so compare in that form
      const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
      const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
      return `rgb(${r},${g},${b})`;
    }
    return s.replace(/\s+/g, '');
  };
  const want = norm(computed);
  const candidates = tokens.filter(t => t.group === group && norm(t.resolved ?? t.value) === want);
  // Prefer semantic names (aliases such as action.primary) over raw palette names.
  // Then the shortest name.
  return [...candidates].sort((a, b) => Number(!!b.aliasOf) - Number(!!a.aliasOf) || a.name.length - b.name.length)[0];
}
