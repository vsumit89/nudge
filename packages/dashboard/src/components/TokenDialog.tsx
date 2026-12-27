import { useState } from 'react';
import { GROUP_TYPES, groupTokens, type RawToken, type Token, type TokenGroup } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GROUPS, tokensUsing } from '../lib/tokens';
import { TokenPreview } from './TokenPreview';

/** Adds a token, or edits the given one. */
export function TokenDialog({
  token,
  tokens,
  busy,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  token: Token | null;
  tokens: Token[];
  busy: boolean;
  error: string;
  onSave: (next: RawToken) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(token?.name ?? '');
  const [value, setValue] = useState(token?.value ?? '');
  const [picked, setPicked] = useState<TokenGroup | null>(null);

  const others = tokens.filter((t) => t.name !== token?.name);
  const next: RawToken = {
    name: name.trim().replace(/^--/, ''),
    value: value.trim(),
    type: picked ? GROUP_TYPES[picked] : token?.type,
  };
  const shown = groupTokens([...others, next]).at(-1)!; // worked out live, so the category follows the value
  const taken = others.some((t) => t.name === next.name);
  const users = token ? tokensUsing(others, token.name) : [];
  const hex = /^#[0-9a-f]{6}$/i.test(next.value) ? next.value : null;
  const label = 'mb-1.5 block font-mono text-xs text-muted-foreground';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{token ? 'Edit token' : 'Add a token'}</DialogTitle>
          <DialogDescription>
            This changes Nudge only. To change your code too, export the file and add it to your repo.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!taken) onSave(next);
          }}
        >
          <div>
            <label htmlFor="token-name" className={label}>
              Name
            </label>
            <Input id="token-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="color-brand" className="font-mono" maxLength={200} required />
            {taken && (
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                Another token already has this name.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="token-value" className={label}>
              Value
            </label>
            <div className="flex items-center gap-2">
              <TokenPreview token={shown} />
              <Input id="token-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder="#5338E8" className="font-mono" maxLength={5000} required />
              {hex && (
                <input
                  type="color"
                  value={hex.toLowerCase()}
                  onChange={(e) => setValue(e.target.value)}
                  aria-label="Pick a colour"
                  title="Pick a colour"
                  className="h-10 w-10 flex-none cursor-pointer border border-input bg-card p-1"
                />
              )}
            </div>
          </div>
          <div>
            <label htmlFor="token-group" className={label}>
              Category
            </label>
            <Select value={shown.group} onValueChange={(g) => setPicked(g as TokenGroup)}>
              <SelectTrigger id="token-group">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GROUPS.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {users.length > 0 && (
            <p className="border border-marker-line bg-marker-tint px-3 py-2 text-[13px] leading-relaxed text-marker">
              Used by {users.map((t) => t.name).slice(0, 4).join(', ')}
              {users.length > 4 && ` and ${users.length - 4} more`}. A new name is updated there too. Deleting it breaks them.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            {token && (
              <Button type="button" variant="destructive-outline" size="sm" onClick={onDelete} disabled={busy}>
                Delete
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={onClose} className="ml-auto">
              Cancel
            </Button>
            <Button type="submit" size="sm" busy={busy} disabled={taken || !next.name || !next.value}>
              {busy ? 'Saving…' : token ? 'Save' : 'Add token'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
