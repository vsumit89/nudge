import type { Token } from '@nudge/shared';
import { inFamilies } from '../lib/tokens';
import { TokenTile } from './TokenTile';

/** One category, split by the first part of the names. */
export function TokenGroupSection({
  label,
  tokens,
  onEdit,
}: {
  label: string;
  tokens: Token[];
  onEdit?: (token: Token) => void;
}) {
  const families = inFamilies(tokens);
  return (
    <section aria-label={label} className="flex flex-col gap-4">
      <h2 className="font-display text-xl font-bold">
        {label} <span className="font-sans text-sm font-normal text-muted-foreground">{tokens.length}</span>
      </h2>
      {families.map(([family, list]) => (
        <div key={family}>
          {families.length > 1 && <h3 className="mb-2 text-[13px] font-semibold text-muted-foreground">{family}</h3>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2">
            {list.map((t) => (
              <li key={t.name} className="min-w-0">
                <TokenTile token={t} onEdit={onEdit && (() => onEdit(t))} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
