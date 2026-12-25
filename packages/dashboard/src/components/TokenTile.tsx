import type { Token } from '@nudge/shared';
import { TokenPreview } from './TokenPreview';

export function TokenTile({ token, onEdit }: { token: Token; onEdit?: () => void }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      disabled={!onEdit}
      title={`${token.name}: ${token.value}`}
      className="flex w-full min-w-0 items-center gap-3 rounded-md border border-border-subtle bg-card p-2.5 text-left transition-all duration-150 enabled:hover:border-input enabled:hover:bg-surface-hover enabled:active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <TokenPreview token={token} />
      <span className="min-w-0">
        <span className="block truncate font-mono text-[13px] font-medium">{token.name}</span>
        <span className="block truncate font-mono text-xs text-muted-foreground">{token.value}</span>
        {token.unresolved && <span className="block text-xs text-destructive">Points to a token that isn&apos;t here</span>}
      </span>
    </button>
  );
}
