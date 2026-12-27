import type { Token } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { groupOf } from '../lib/tokens';
import { TokenPreview } from './TokenPreview';

/** Everything about the picked token: what it looks like and what the agent writes for it. */
export function TokenInspector({ token, onEdit }: { token: Token; onEdit?: () => void }) {
  const group = groupOf(token);
  const value = token.resolved ?? token.value;
  const facts = [
    ['Used for', group.property || 'anything'],
    ['Written as', token.value],
  ];
  return (
    <Card role="region" aria-label={`Token ${token.name}`} className="flex flex-col">
      <CardHeader>
        <h2 className="break-words font-normal">{token.name}</h2>
        <span className={cn('flex-none', group.text)}>{group.one}</span>
      </CardHeader>
      <div className="flex items-center gap-4 border-b border-line-soft px-[18px] py-[22px]">
        <TokenPreview token={token} className="h-14 w-14" />
        <span
          className={cn(
            'break-all',
            // The dot-matrix type is only readable for short values.
            value.length <= 12 ? 'font-display text-[40px] font-black leading-none' : 'line-clamp-4 font-mono text-sm'
          )}
        >
          {value}
        </span>
      </div>
      <dl>
        {facts.map(([label, text]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-line-row px-[18px] py-3.5">
            <dt className="flex-none text-sm">{label}</dt>
            <dd className="line-clamp-3 break-all text-right font-mono text-[13px] text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      {token.unresolved ? (
        <p className="px-[18px] py-4 text-sm text-destructive">This points to a token that isn&apos;t here.</p>
      ) : (
        <div className="flex flex-col gap-2 px-[18px] py-4">
          <span className="font-mono text-xs text-muted-foreground">what the agent writes</span>
          <code className="break-all border border-border bg-success-tint px-3 py-2.5 font-mono text-[13px] text-success">
            + {group.property && `${group.property}: `}var(--{token.name})
          </code>
        </div>
      )}
      {onEdit && (
        <div className="border-t border-line-soft px-[18px] py-4">
          <Button variant="outline" size="sm" className="w-full" onClick={onEdit}>
            Edit token
          </Button>
        </div>
      )}
    </Card>
  );
}
