import type { Token } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import type { TokenImport } from '../lib/tokens';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Shows what new files hold, and asks what to do with the tokens that are here already. */
export function TokenImportDialog({
  files,
  current,
  busy,
  error,
  onAdd,
  onReplace,
  onClose,
}: {
  files: TokenImport;
  current: Token[];
  busy: boolean;
  error: string;
  onAdd: () => void;
  onReplace: () => void;
  onClose: () => void;
}) {
  const { label, tokens: incoming, clashes, problems } = files;
  const now = new Map(current.map((t) => [t.name, t.value]));
  const added = incoming.filter((t) => !now.has(t.name)).length;
  const changed = incoming.filter((t) => now.has(t.name) && now.get(t.name) !== t.value).length;
  const gone = current.length - (incoming.length - added);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {label}?</DialogTitle>
          <DialogDescription>
            {current.length
              ? `${incoming.length} tokens found: ${added} new, ${changed} with a different value, ${incoming.length - added - changed} the same.`
              : `${incoming.length} tokens found.`}
          </DialogDescription>
        </DialogHeader>
        {current.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-sm">
            <li>
              <strong>Add:</strong> the new values win, and your other tokens stay.
            </li>
            <li>
              <strong>Replace all:</strong>{' '}
              {gone ? `${gone} of your tokens aren't in the upload, and are removed.` : 'nothing is removed, since the upload has them all.'}
            </li>
          </ul>
        )}
        {clashes.length > 0 && (
          <p className="break-words border border-marker-line bg-marker-tint px-3 py-2 text-[13px] leading-relaxed text-marker">
            {clashes.length === 1 ? '1 name has' : `${clashes.length} names have`} different values in different files. The last file&apos;s value is
            used: {clashes.slice(0, 5).join(', ')}
            {clashes.length > 5 && ` and ${clashes.length - 5} more`}.
          </p>
        )}
        {problems.length > 0 && (
          <div className="break-words border border-destructive-line bg-destructive-tint px-3 py-2 text-[13px] leading-relaxed text-destructive">
            <strong>Left out:</strong>
            <ul>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {current.length > 0 && (
            <Button variant="outline" size="sm" onClick={onReplace} disabled={busy}>
              Replace all
            </Button>
          )}
          <Button size="sm" onClick={onAdd} busy={busy}>
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
