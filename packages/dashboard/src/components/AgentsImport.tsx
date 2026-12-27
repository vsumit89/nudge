import { useState } from 'react';
import { Github } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '../api';

/** Starts an empty AGENTS.md from the one that's already in the repo. */
export function AgentsImport({ repoId, onLoad }: { repoId: string; onLoad: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    setBusy(true);
    setMessage('');
    try {
      const { text } = await api.getAgentsMdFile(repoId);
      if (text?.trim()) return onLoad(text);
      setMessage('This repo has no AGENTS.md yet. Write it here.');
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft px-[18px] py-2.5">
      <Button type="button" variant="outline" size="sm" onClick={load} busy={busy}>
        <Github className="h-3.5 w-3.5" aria-hidden="true" />
        Load from GitHub
      </Button>
      <span role="status" className="text-[13px] text-muted-foreground">
        {message || 'Already have an AGENTS.md in the repo? Start from that.'}
      </span>
    </div>
  );
}
