import { Braces, CheckSquare, Code, Heading1, Heading2, Heading3, List, ListOrdered, Minus, Quote, ShieldAlert, Terminal, TestTube, Type, type LucideIcon } from 'lucide-react';
import type { Token } from '@nudge/shared';

export interface SlashItem {
  title: string;
  /** Under the title. */
  hint: string;
  /** On the right: what it types. */
  sign?: string;
  /** Other words people look for. */
  also?: string;
  group: 'Blocks' | 'Ready-made sections' | 'Design tokens';
  icon: LucideIcon;
  /** What gets inserted. The caret lands on "‸", or at the end. */
  insert: string;
  /** Goes in the middle of a line rather than starting its own. */
  inline?: boolean;
}

const block = (title: string, hint: string, sign: string, icon: LucideIcon, insert: string, also = ''): SlashItem => ({
  title, hint, sign, icon, insert, also, group: 'Blocks',
});
const section = (title: string, hint: string, icon: LucideIcon, insert: string, also = ''): SlashItem => ({
  title, hint, icon, insert, also, group: 'Ready-made sections',
});

export const SLASH_ITEMS: SlashItem[] = [
  block('Heading 1', 'The title', '#', Heading1, '# ', 'h1'),
  block('Heading 2', 'A section', '##', Heading2, '## ', 'h2'),
  block('Heading 3', 'A smaller section', '###', Heading3, '### ', 'h3'),
  block('Bulleted list', 'Rules, one per line', '-', List, '- ', 'bullet unordered'),
  block('Numbered list', 'Steps in order', '1.', ListOrdered, '1. ', 'ordered'),
  block('To-do list', 'Things to check', '[ ]', CheckSquare, '- [ ] ', 'task checkbox checklist'),
  block('Code', 'A command or an example', '```', Code, '```\n‸\n```', 'snippet fence'),
  block('Quote', 'Something to stand out', '>', Quote, '> ', 'callout note'),
  block('Divider', 'A line across', '---', Minus, '---\n', 'rule separator hr'),
  section('Commands', 'How to run, build and test', Terminal, '## Commands\n\n- Install: `npm install`\n- Run: `npm run dev`\n- Check: `npm run lint`‸\n', 'scripts setup'),
  section('Code style', 'How your code is written', Type, '## Code style\n\n- Reuse existing components before making new ones.\n- One component per file.\n- ‸\n', 'conventions'),
  section('Design rules', 'Tokens, spacing and colour', Braces, '## Design rules\n\n- Use design tokens. Never write raw colours or sizes.\n- ‸\n', 'tokens system'),
  section('Testing', 'What must pass', TestTube, '## Testing\n\n- [ ] Lint and types pass\n- [ ] ‸\n', 'checks'),
  section('Never do', 'What the agent must leave alone', ShieldAlert, '## Never do\n\n- Don\u2019t add packages.\n- Don\u2019t change files you weren\u2019t asked about.\n- ‸\n', 'forbidden avoid dont'),
];

/** What "/" offers for the words typed after it. Tokens join in once there's something to search for. */
export function slashItems(query: string, tokens: Token[]): SlashItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const found = SLASH_ITEMS.filter((s) => has(`${s.title} ${s.also} ${s.sign ?? ''}`));
  if (query.length < 2) return found;
  const matching = tokens.filter((t) => has(`token ${t.name}`)).slice(0, 20);
  return [
    ...found,
    ...matching.map((t): SlashItem => ({
      title: t.name, hint: t.resolved ?? t.value, group: 'Design tokens', icon: Braces, insert: `\`var(--${t.name})\``, inline: true,
    })),
  ];
}
