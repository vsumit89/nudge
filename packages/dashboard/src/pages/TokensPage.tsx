import { useState } from 'react';
import { Check } from 'lucide-react';
import type { RawToken, RepoRecord, Token, TokenGroup } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { Blocks } from '../components/Blocks';
import { TabIntro } from '../components/TabIntro';
import { TokenDialog } from '../components/TokenDialog';
import { TokenDropzone } from '../components/TokenDropzone';
import { TokenExportMenu } from '../components/TokenExportMenu';
import { TokenGroupCells } from '../components/TokenGroupCells';
import { TokenImportDialog } from '../components/TokenImportDialog';
import { TokenInspector } from '../components/TokenInspector';
import { TOKEN_COLUMNS, TokenRow } from '../components/TokenRow';
import { timeAgo } from '../lib/time';
import { GROUPS, mergeTokens, readTokenFiles, replaceToken, withoutRepeats, type TokenImport } from '../lib/tokens';
import { useSession } from '../session';

/** One repo's design tokens. Every change is saved straight away and can be undone. */
export function TokensPage({ repo, onSaved }: { repo: RepoRecord; onSaved: () => Promise<void> }) {
  const { isAdmin } = useSession();
  const [group, setGroup] = useState<TokenGroup | null>(null);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState('');
  const [editing, setEditing] = useState<Token | 'new' | null>(null);
  const [upload, setUpload] = useState<TokenImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ message: string; before: Token[] | null } | null>(null);

  const tokens = withoutRepeats(repo.tokens);
  const source = repo.tokensSource;
  const query = search.trim().toLowerCase();
  const found = tokens.filter((t) => `${t.name} ${t.value}`.toLowerCase().includes(query));
  const active = found.some((t) => t.group === group) ? group : null;
  const shown = GROUPS.filter((g) => !active || g.id === active).flatMap((g) => found.filter((t) => t.group === g.id));
  const selected = shown.find((t) => t.name === picked) ?? shown[0];

  const save = async (next: RawToken[], message: string, from?: TokenImport, undo = true) => {
    setBusy(true);
    setError('');
    try {
      await api.saveTokens(repo.id, {
        tokens: next.map((t) => ({ name: t.name, value: t.value, type: t.type })),
        baseId: source?.tokenSetId,
        ...(from && { kind: from.kind, fileName: from.label }),
      });
      await onSaved();
      setDone({ message, before: undo ? tokens : null });
      setEditing(null);
      setUpload(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openFiles = async (files: File[]) => {
    setError('');
    setDone(null);
    const next = await readTokenFiles(files);
    if (!next.tokens.length) setError(next.problems.join(' '));
    // Ask only when there's something to decide or to know.
    else if (tokens.length || next.clashes.length || next.problems.length) setUpload(next);
    else void save(next.tokens, `${next.tokens.length} tokens added.`, next);
  };

  /** On a small screen there's no room beside the table, so a row opens its form. */
  const pick = (token: Token) => {
    setPicked(token.name);
    if (isAdmin && !window.matchMedia('(min-width: 1024px)').matches) open(token);
  };

  const open = (what: Token | 'new') => {
    setError('');
    setDone(null);
    setEditing(what);
  };

  return (
    <>
      <TabIntro>
        The extension offers these values while people edit, and the agent writes them the way your code does.
      </TabIntro>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        {isAdmin && <TokenDropzone onFiles={openFiles} />}
        {tokens.length > 0 && <TokenExportMenu tokens={tokens} name={repo.id.split('/')[1]} />}
        {isAdmin && (
          <Button className="shadow-press" onClick={() => open('new')}>
            Add token
          </Button>
        )}
      </div>

      <div role="status" className="-my-1 min-h-5 font-mono text-[13px]">
        {busy && !editing && !upload ? (
          <span className="inline-flex items-center gap-2.5 text-violet-text">
            <Blocks />
            saving tokens
          </span>
        ) : error && !editing && !upload ? (
          <span role="alert" className="text-destructive">
            {error}
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {done && (
              <span className="inline-flex animate-card-in items-center gap-2 text-success">
                <Check className="h-4 w-4" aria-hidden="true" />
                {done.message}
                {done.before && (
                  <button
                    type="button"
                    onClick={() => save(done.before!, 'Undone.', undefined, false)}
                    className="text-link ml-1"
                  >
                    Undo
                  </button>
                )}
              </span>
            )}
            {source && tokens.length > 0 && (
              <span className="text-muted-foreground">
                {tokens.length} tokens · {source.fileName} · changed {timeAgo(source.uploadedAt)}
              </span>
            )}
          </span>
        )}
      </div>

      {tokens.length === 0 ? (
        <section className="panel flex flex-col items-center gap-2.5 px-6 py-12 text-center">
          <span className="font-display text-5xl font-black leading-none text-faint" aria-hidden="true">
            0 tokens
          </span>
          <h2 className="text-lg font-medium">No tokens yet</h2>
          <p className="text-[15px] text-muted-foreground">
            {isAdmin ? 'Drop your files above to see what Nudge finds.' : 'Ask an Admin to add them.'}
          </p>
        </section>
      ) : (
        <>
          <TokenGroupCells tokens={found} active={active} onPick={setGroup} />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="border border-border">
              <div className="sticky top-[60px] z-10 border-b border-line-soft bg-background max-md:static">
                <Input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tokens"
                  aria-label="Search tokens"
                  className="h-11 border-0 border-b border-line-soft bg-transparent px-[18px] font-mono text-[13px] focus-visible:ring-inset"
                />
                <div
                  aria-hidden="true"
                  className={cn(TOKEN_COLUMNS, 'py-2 font-mono text-xs text-muted-foreground')}
                >
                  <span>name</span>
                  <span className="max-sm:hidden">group</span>
                  <span>value</span>
                </div>
              </div>
              <div role="group" aria-label="Tokens">
                {shown.map((t) => (
                  <TokenRow key={t.name} token={t} selected={t === selected} onSelect={() => pick(t)} />
                ))}
              </div>
              {!found.length && (
                <p className="px-[18px] py-6 text-sm text-muted-foreground">No tokens match “{search}”.</p>
              )}
            </div>
            {selected && (
              <div className="sticky top-[84px] max-lg:hidden">
                <TokenInspector token={selected} onEdit={isAdmin ? () => open(selected) : undefined} />
              </div>
            )}
          </div>
        </>
      )}

      {editing && (
        <TokenDialog
          token={editing === 'new' ? null : editing}
          tokens={tokens}
          busy={busy}
          error={error}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            setPicked(next.name);
            void (editing === 'new'
              ? save([...tokens, next], `${next.name} added.`)
              : save(replaceToken(tokens, editing.name, next), `${next.name} saved.`));
          }}
          onDelete={() => editing !== 'new' && save(tokens.filter((t) => t.name !== editing.name), `${editing.name} deleted.`)}
        />
      )}
      {upload && (
        <TokenImportDialog
          files={upload}
          current={tokens}
          busy={busy}
          error={error}
          onClose={() => setUpload(null)}
          onAdd={() => save(mergeTokens(tokens, upload.tokens), `${upload.label} added.`, upload)}
          onReplace={() => save(upload.tokens, `Replaced with ${upload.label}.`, upload)}
        />
      )}
    </>
  );
}
