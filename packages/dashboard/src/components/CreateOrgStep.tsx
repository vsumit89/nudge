import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '../api';
import { useSession } from '../session';

export function CreateOrgStep({ onCreated, onCancel }: { onCreated: () => void; onCancel?: () => void }) {
  const { refresh } = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.createOrg({ name: name.trim() });
      await refresh();
      onCreated();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-4xl font-black leading-none">Create your organization</h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">Repos, requests and teammates live here.</p>
      </div>
      <div>
        <label htmlFor="org-name" className="mb-1.5 block font-mono text-xs text-muted-foreground">
          Organization name
        </label>
        <Input
          id="org-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Acme"
          maxLength={80}
          autoFocus
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-4">
        <Button type="submit" busy={busy} disabled={!name.trim()} className="flex-1">
          {busy ? 'Creating…' : 'Create organization'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
