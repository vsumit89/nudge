import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import type { RawToken, RepoRecord, Token, TokenGroup } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { TokenDialog } from '../components/TokenDialog';
import { TokenExportMenu } from '../components/TokenExportMenu';
import { TokenGroupSection } from '../components/TokenGroupSection';
import { TokenImportDialog } from '../components/TokenImportDialog';
import { TokenUploadButton } from '../components/TokenUploadButton';
import { timeAgo } from '../lib/time';
import { GROUPS, mergeTokens, readTokenFiles, replaceToken, withoutRepeats, type TokenImport } from '../lib/tokens';
import { useSession } from '../session';

/** One repo's design tokens. Every change is saved straight away and can be undone. */
export function TokensPage({ repos, onSaved }: { repos: RepoRecord[]; onSaved: () => Promise<void> }) {
  const { owner, name } = useParams();
  const { isAdmin } = useSession();
  const repo = repos.find((r) => r.id === `${owner}/${name}`);
  const [group, setGroup] = useState<TokenGroup | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Token | 'new' | null>(null);
  const [upload, setUpload] = useState<TokenImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ message: string; before: Token[] | null } | null>(null);

  if (!repo) return <main className="mx-auto max-w-[1280px] px-8 py-16 text-center text-sm text-muted-foreground">That repo isn&apos;t connected.</main>;

  const tokens = withoutRepeats(repo.tokens);
  const source = repo.tokensSource;
  const query = search.trim().toLowerCase();
  const found = tokens.filter((t) => `${t.name} ${t.value}`.toLowerCase().includes(query));
  const groups = GROUPS.map((g) => ({ ...g, tokens: found.filter((t) => t.group === g.id) })).filter((g) => g.tokens.length);
  const active = groups.some((g) => g.id === group) ? group : null;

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

  const open = (what: Token | 'new') => {
    setError('');
    setDone(null);
    setEditing(what);
  };

  const status = (
    <div role="status" className="min-h-6 text-[13px]">
      {done && (
        <span className="inline-flex animate-card-in items-center gap-1.5 font-medium text-success">
          <Check className="h-4 w-4" aria-hidden="true" />
          {done.message}
          {done.before && (
            <button
              type="button"
              disabled={busy}
              onClick={() => save(done.before!, 'Undone.', undefined, false)}
              className="ml-1 rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              Undo
            </button>
          )}
        </span>
      )}
      {error && !editing && !upload && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </div>
  );

  return (
    <main className="mx-auto max-w-[1280px] px-8 py-7 pb-14 max-md:px-4">
      <div className="text-[13px] text-muted-foreground">
        <Link to="/repos" className="underline underline-offset-2">
          Repos
        </Link>{' '}
        / <span className="font-mono">{repo.id}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-bold leading-tight tracking-tight">Design tokens</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {source && tokens.length > 0
              ? `${tokens.length} tokens · ${source.fileName} · changed ${timeAgo(source.uploadedAt)}`
              : 'The extension offers these while you edit styles.'}
          </p>
        </div>
        {tokens.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <TokenExportMenu tokens={tokens} name={repo.id.split('/')[1]} />
            {isAdmin && (
              <>
                <TokenUploadButton onFiles={openFiles} />
                <Button size="sm" onClick={() => open('new')}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add token
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="mb-3 mt-2">{status}</div>

      {tokens.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-input px-6 py-16 text-center">
          <h2 className="font-display text-[22px] font-bold">No tokens yet</h2>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Upload one or more JSON files (W3C, Style Dictionary or Tokens Studio), or CSS files with variables like --space-3: 12px.
          </p>
          {isAdmin ? (
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <TokenUploadButton onFiles={openFiles} variant="default" />
              <Button variant="outline" size="sm" onClick={() => open('new')}>
                Add one by hand
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Ask an Admin to add them.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 lg:grid-cols-[210px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 lg:sticky lg:top-24 lg:self-start">
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tokens" aria-label="Search tokens" />
            <nav aria-label="Categories" className="flex flex-wrap gap-1 lg:flex-col">
              {[{ id: null, label: 'All', tokens: found }, ...groups].map((g) => (
                <button
                  key={g.label}
                  type="button"
                  aria-pressed={active === g.id}
                  onClick={() => setGroup(g.id)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                    active === g.id ? 'bg-primary-tint font-semibold text-primary-dark' : 'hover:bg-surface-nav'
                  )}
                >
                  {g.label}
                  <span className="text-xs font-normal text-muted-foreground">{g.tokens.length}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="flex min-w-0 flex-col gap-9">
            {groups
              .filter((g) => !active || g.id === active)
              .map((g) => (
                <TokenGroupSection key={g.id} label={g.label} tokens={g.tokens} onEdit={isAdmin ? open : undefined} />
              ))}
            {!found.length && <p className="py-10 text-center text-sm text-muted-foreground">No tokens match “{search}”.</p>}
          </div>
        </div>
      )}

      {editing && (
        <TokenDialog
          token={editing === 'new' ? null : editing}
          tokens={tokens}
          busy={busy}
          error={error}
          onClose={() => setEditing(null)}
          onSave={(next) =>
            editing === 'new'
              ? save([...tokens, next], `${next.name} added.`)
              : save(replaceToken(tokens, editing.name, next), `${next.name} saved.`)
          }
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
    </main>
  );
}
