import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inline, parseMarkdown, type Block } from '@/lib/markdown';

const HEADINGS = [
  'text-[28px] font-semibold leading-tight tracking-tight',
  'mt-3 border-b border-line-soft pb-2 text-xl font-semibold',
  'mt-1 text-base font-semibold',
  'text-[15px] font-semibold text-muted-foreground',
];

function words(text: string): ReactNode[] {
  return inline(text).map((part, i) => {
    const inside = (n: number) => part.text.slice(n, -n);
    if (part.kind === 'bold') return <strong key={i} className="font-semibold">{words(inside(2))}</strong>;
    if (part.kind === 'italic') return <em key={i}>{words(inside(1))}</em>;
    if (part.kind === 'strike') return <s key={i} className="text-muted-foreground">{words(inside(2))}</s>;
    if (part.kind === 'code') {
      return <code key={i} className="break-words bg-violet-tint px-1.5 py-0.5 font-mono text-[.88em] text-violet-soft">{inside(1)}</code>;
    }
    const link = part.kind === 'link' ? part.text.match(/^\[(.+)\]\((.+)\)$/) : null;
    const href = part.kind === 'url' ? part.text : (link?.[2] ?? '');
    const label = link?.[1] ?? part.text;
    if (/^https?:\/\//.test(href)) return <a key={i} href={href} target="_blank" rel="noreferrer" className="text-link">{label}</a>;
    // Paths inside the repo have nowhere to go from here.
    return link ? <span key={i} title={href} className="underline decoration-line-soft underline-offset-4">{label}</span> : part.text;
  });
}

function draw(blocks: Block[]): ReactNode[] {
  return blocks.map((b, i) => {
    switch (b.kind) {
      case 'heading': {
        const Tag = `h${Math.min(b.level + 2, 6)}` as 'h3'; // the page already has its own h1 and h2
        return <Tag key={i} className={HEADINGS[Math.min(b.level, 4) - 1]}>{words(b.text)}</Tag>;
      }
      case 'text':
        return <p key={i}>{words(b.text)}</p>;
      case 'code':
        return <pre key={i} className="overflow-x-auto border border-line-soft bg-background px-4 py-3 font-mono text-[13px] leading-relaxed">{b.text}</pre>;
      case 'rule':
        return <hr key={i} className="my-2 border-line-soft" />;
      case 'quote':
        return <blockquote key={i} className="flex flex-col gap-3 border-l-2 border-violet-text pl-4 text-muted-foreground">{draw(b.blocks)}</blockquote>;
      case 'table':
        return (
          <div key={i} className="overflow-x-auto">
            <table className="w-full border border-line-soft text-sm">
              <thead>
                <tr>{b.head.map((c, n) => <th key={n} className="border-b border-line-soft px-3 py-2 text-left font-medium text-muted-foreground">{words(c)}</th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>{row.map((c, n) => <td key={n} className="border-b border-line-row px-3 py-2">{words(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'list': {
        const List = b.start === null ? 'ul' : 'ol';
        const tasks = b.items.every((item) => item.checked !== null);
        return (
          <List
            key={i}
            start={b.start ?? undefined}
            className={cn(
              'flex flex-col gap-1.5 marker:text-violet-text',
              !tasks && (b.start === null ? 'list-[square] pl-5' : 'list-decimal pl-6')
            )}
          >
            {b.items.map((item, n) =>
              item.checked === null ? (
                <li key={n} className="pl-1 [&>*+*]:mt-1.5">{draw(item.blocks)}</li>
              ) : (
                <li key={n} className="flex list-none gap-2.5">
                  <span
                    role="img"
                    aria-label={item.checked ? 'done' : 'to do'}
                    className={cn('mt-[5px] flex h-4 w-4 flex-none items-center justify-center border', item.checked ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}
                  >
                    {item.checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <div className="min-w-0 flex-1 [&>*+*]:mt-1.5">{draw(item.blocks)}</div>
                </li>
              )
            )}
          </List>
        );
      }
    }
  });
}

/** Markdown the way it reads, with real headings, lists and checkboxes. */
export function MarkdownView({ text }: { text: string }) {
  return <div className="flex flex-col gap-3 break-words text-[15px] leading-relaxed">{draw(parseMarkdown(text))}</div>;
}
