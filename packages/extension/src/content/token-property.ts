import type { Token, TokenGroup } from '@nudge/shared';

const BY_GROUP: Record<TokenGroup, string[]> = {
  space: ['padding', 'gap', 'margin'],
  font: ['font-size'],
  radius: ['border-radius'],
  shadow: ['box-shadow'],
  gradient: ['background'],
  color: ['color', 'background-color', 'border-color'],
  other: [],
};

/** What a colour's name says it's for, most telling first. */
const COLOR_HINTS: [RegExp, string][] = [
  [/(^|-)(bg|background|surface|fill|overlay|canvas)(-|$)/, 'background-color'],
  [/(^|-)(border|divider|outline|stroke)(-|$)/, 'border-color'],
  [/(^|-)(text|fg|foreground|font|ink|icon)(-|$)|.-colou?r$/, 'color'],
];

/**
 * The properties a token can be used for, best first. A colour whose name says
 * nothing goes on the text if the element has some, or else on its background.
 */
export function propertiesFor(token: Token, hasText: boolean): string[] {
  const all = BY_GROUP[token.group];
  if (token.group !== 'color') return all;
  const name = token.name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();
  const best = COLOR_HINTS.find(([hint]) => hint.test(name))?.[1] ?? (hasText ? 'color' : 'background-color');
  return [best, ...all.filter((p) => p !== best)];
}
