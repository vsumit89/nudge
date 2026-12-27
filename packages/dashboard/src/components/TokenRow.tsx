import type { Token } from '@nudge/shared';
import { cn } from '@/lib/utils';
import { groupOf } from '../lib/tokens';
import { TokenPreview } from './TokenPreview';

export const TOKEN_COLUMNS =
  'grid w-full grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-3.5 px-[18px] sm:grid-cols-[minmax(0,1.4fr)_96px_minmax(0,1fr)]';

export function TokenRow({ token, selected, onSelect }: { token: Token; selected: boolean; onSelect: () => void }) {
  const group = groupOf(token);
  const drawn = token.group === 'color' || token.group === 'gradient';
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        TOKEN_COLUMNS,
        'border-b border-l-[3px] border-b-line-row py-2.5 pl-[15px] text-left font-mono text-[13px] transition-colors duration-150 last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        selected ? 'border-l-violet-text bg-violet-wash' : 'border-l-transparent hover:bg-secondary'
      )}
    >
      <span className="break-words">{token.name}</span>
      <span className={cn('text-xs max-sm:hidden', group.text)}>{group.one}</span>
      <span className="flex items-center gap-2">
        {drawn && !token.unresolved && <TokenPreview token={token} className="h-3.5 w-3.5" />}
        <span className={cn('truncate', token.unresolved && 'text-destructive')}>{token.value}</span>
      </span>
    </button>
  );
}
