import { useEffect, useState, type ReactNode } from 'react';
import { Github } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { CodeHostInfo, RepoRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, connectHostUrl } from '../api';
import { RepoPicker, type PickedRepo } from './RepoPicker';

/** What ?connected= says after coming back from the code host. */
const RESULTS: Record<string, string> = {
  requested: 'Your request was sent. An owner of that GitHub organization has to approve Nudge, then connect again here.',
  cancelled: 'Nothing was connected. Try again when you\u2019re ready.',
  state: 'That link had expired. Please connect again.',
  failed: 'GitHub didn\u2019t answer as expected. Please try again.',
};

const linkClass = 'underline underline-offset-2 transition-colors hover:text-foreground';

/** Connect a repo from GitHub, or type its name when that isn't possible yet. */
export function ConnectRepoForm({
  returnTo,
  onConnected,
  secondary,
}: {
  /** Where to land after GitHub; the page there must show this form again. */
  returnTo: string;
  onConnected: (repo: RepoRecord) => void;
  /** The other button, e.g. Cancel or Skip. */
  secondary: ReactNode;
}) {
  const [params] = useSearchParams();
  const [host, setHost] = useState<CodeHostInfo | null>(null);
  const [picked, setPicked] = useState<PickedRepo | null>(null);
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const result = RESULTS[params.get('connected') ?? ''];

  useEffect(() => {
    api
      .getCodeHosts()
      .then((res) => {
        setHost(res.hosts[0]);
        if (!res.hosts[0].configured) setTyping(true);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  if (!host) {
    return (
      <p role="status" className="py-6 text-center text-sm text-muted-foreground">
        {error || 'Loading\u2026'}
      </p>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const repo = await api.createRepo({
        id: typing ? name.trim() : picked!.name,
        stagingUrl: url.trim(),
        connection: typing ? undefined : { host: host.id, connectionId: picked!.connectionId },
      });
      onConnected(repo);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const notice = result && (
    <p role="status" className="animate-card-in rounded-md bg-marker-tint px-3 py-2 text-[13px] leading-relaxed text-marker-text">
      {result}
    </p>
  );

  if (!typing && host.accounts.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {notice}
        <Button variant="dark" asChild>
          <a href={connectHostUrl(host.id, returnTo)}>
            <Github className="h-4 w-4" aria-hidden="true" />
            Connect {host.name}
          </a>
        </Button>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          You choose which repos Nudge can use. It opens pull requests and never merges by itself.
        </p>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setTyping(true)} className={`text-[13px] text-muted-foreground ${linkClass}`}>
            Type a repo name instead
          </button>
          {secondary}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
      {notice}
      {typing ? (
        <div>
          <label htmlFor="repo-name" className="mb-1.5 block text-xs text-muted-foreground">
            Repository (owner/name)
          </label>
          <Input id="repo-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="acme/web" className="font-mono" required />
          {host.configured ? (
            <button type="button" onClick={() => setTyping(false)} className={`mt-2 text-[13px] text-muted-foreground ${linkClass}`}>
              Use {host.name} instead
            </button>
          ) : (
            <p className="mt-2 text-[13px] text-muted-foreground">
              {host.name} isn&apos;t set up on this server yet. You can connect this repo for real later.
            </p>
          )}
        </div>
      ) : (
        <div>
          <RepoPicker accounts={host.accounts} value={picked} onChange={setPicked} refreshHref={connectHostUrl(host.id, returnTo)} />
          <p className="mt-2 text-[13px] text-muted-foreground">
            Not listed?{' '}
            <a href={connectHostUrl(host.id, returnTo, true)} className={linkClass}>
              Give Nudge access on {host.name}
            </a>
            , then refresh.
          </p>
        </div>
      )}
      <div>
        <label htmlFor="repo-url" className="mb-1.5 block text-xs text-muted-foreground">
          Where is it running?
        </label>
        <Input id="repo-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="staging.acme.app or localhost:3000" className="font-mono" aria-describedby="repo-url-help" required />
        <p id="repo-url-help" className="mt-1.5 text-xs text-muted-foreground">
          Changes made on pages at this address go to this repo.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {secondary}
        <Button type="submit" variant="dark" size="sm" disabled={busy || !url.trim() || (typing ? !name.trim() : !picked)}>
          {busy ? 'Connecting\u2026' : 'Connect repository'}
        </Button>
      </div>
    </form>
  );
}
