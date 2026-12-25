import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import { BROWSER_TAGS, WRAPPERS } from './tags.js';

/** Where an element is written. */
export const SRC = 'data-nudge-src';
/** Where the component around it is used. Reaches the page when the component passes its props on. */
export const USE = 'data-nudge-use';

interface Node {
  type: string;
  start: number;
  end: number;
  loc: { start: { line: number; column: number } };
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node => typeof (value as Node | null)?.type === 'string';

function visit(node: Node, each: (node: Node) => void): void {
  each(node);
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) if (isNode(child)) visit(child, each);
  }
}

/** Which label an opening tag gets, or null to leave it alone. */
function labelFor(name: Node): string | null {
  const text = String(name.name ?? '');
  if (name.type === 'JSXMemberExpression') {
    return WRAPPERS.test(String((name.property as Node).name)) ? null : USE; // <Menu.Item>
  }
  if (name.type !== 'JSXIdentifier') return null; // <svg:rect>
  if (/^[a-z]/.test(text)) return BROWSER_TAGS.has(text) || text.includes('-') ? SRC : null;
  return WRAPPERS.test(text) ? null : USE;
}

/**
 * Adds the labels to one JSX file. `file` is its path from the repo root.
 * Null when there's nothing to label. Throws if the file can't be parsed.
 */
export function labelJsx(code: string, file: string, components = true): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['jsx', /\.tsx$/.test(file) ? 'typescript' : 'flow', 'decorators-legacy'],
    errorRecovery: true,
  });
  const out = new MagicString(code);
  const path = file.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  visit(ast.program as unknown as Node, (node) => {
    if (node.type !== 'JSXOpeningElement') return;
    const name = node.name as Node;
    const label = labelFor(name);
    if (!label || (label === USE && !components)) return;
    const written = (node.attributes as Node[]).some((a) => a.type === 'JSXAttribute' && (a.name as Node).name === label);
    if (written) return;
    // Right after the tag name, so {...props} further on can replace it with the outer use.
    const typeArgs = (node.typeParameters ?? node.typeArguments) as Node | undefined; // <Select<string> …>
    const { line, column } = node.loc.start;
    out.appendLeft((typeArgs ?? name).end, ` ${label}="${path}:${line}:${column + 1}"`);
  });
  return out.hasChanged() ? { code: out.toString(), map: out.generateMap({ source: file, includeContent: true, hires: true }) } : null;
}
