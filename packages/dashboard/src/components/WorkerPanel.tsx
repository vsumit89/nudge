import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { HarnessProviderId, HarnessProviderMeta, RepoRecord, RepoRules } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api } from '../api';
import { useSession } from '../session';
import { Loading } from './Loading';

const TRIAGE_MODELS = ['Claude Haiku', 'Gemini Flash', 'GPT-4o mini'];

/** Who does the work on a repo, and what counts as small enough for it. */
export function WorkerPanel({ repo, onSaved }: { repo: RepoRecord; onSaved: () => Promise<void> }) {
  const { isAdmin } = useSession();
  const [providers, setProviders] = useState<HarnessProviderMeta[] | null>(null);
  const [draft, setDraft] = useState<RepoRules['triage'] | null>(null); // null until something is changed
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getHarnesses()
      .then((res) => setProviders(res.providers))
      .catch((err: Error) => setError(err.message));
  }, []);

  const saved = repo.rules.triage;
  const triage = draft ?? saved;
  const changed = (Object.keys(triage) as (keyof typeof triage)[]).some((key) => triage[key] !== saved[key]);

  const onChange = (next: RepoRules['triage']) => {
    setDraft(next);
    setJustSaved(false);
  };

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      await api.updateRules(repo.id, { triage });
      await onSaved();
      setDraft(null);
      setJustSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!providers) {
    return (
      <Card className="max-w-[860px]">
        <CardHeader>
          <CardTitle>Agent</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : (
            <Loading label="Loading agents" />
          )}
        </CardContent>
      </Card>
    );
  }

  const worker = providers.find((p) => p.id === triage.workerProvider);
  const label = 'mb-1.5 block font-mono text-xs text-muted-foreground';
  // The connection test makes a fixed change, so there's no model to pick or guide.
  const usesModel = worker?.models.length !== 0;
  // The Nudge agent takes every request it's sent; it asks when a note is unclear.
  const triages = usesModel && triage.workerProvider !== 'custom';
  const models = [...new Set([...(worker?.models ?? []), triage.agentModel])]; // keeps a saved one that's no longer offered
  const pickers = [
    {
      id: 'worker',
      label: 'worker',
      value: triage.workerProvider,
      options: providers.map((p) => ({ value: p.id as string, text: `${p.name}${p.status === 'planned' ? ' (later)' : ''}` })),
      set: (v: string) => {
        const models = providers.find((p) => p.id === v)?.models ?? [];
        const agentModel = models.length === 0 || models.includes(triage.agentModel) ? triage.agentModel : models[0];
        onChange({ ...triage, workerProvider: v as HarnessProviderId, agentModel });
      },
    },
    {
      id: 'triage-model',
      label: 'triage model',
      value: triage.triageModel,
      options: TRIAGE_MODELS.map((m) => ({ value: m, text: m })),
      set: (v: string) => onChange({ ...triage, triageModel: v }),
    },
    {
      id: 'agent-model',
      label: 'agent model',
      value: triage.agentModel,
      options: models.map((m) => ({ value: m, text: m })),
      set: (v: string) => onChange({ ...triage, agentModel: v }),
    },
  ];

  return (
    <Card className="max-w-[860px]">
      <CardHeader>
        <CardTitle>Agent</CardTitle>
        {worker && <span className="truncate">{worker.commandHint}</span>}
      </CardHeader>
      <CardContent>
        <fieldset disabled={!isAdmin || saving} className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            {pickers.filter((p) => p.id === 'worker' || (p.id === 'agent-model' ? usesModel : triages)).map((p) => (
              <div key={p.id}>
                <label htmlFor={p.id} className={label}>
                  {p.label}
                </label>
                <Select value={p.value} onValueChange={p.set}>
                  <SelectTrigger id={p.id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {p.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.text}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          {worker && <p className="text-[13px] text-muted-foreground">{worker.description}</p>}
          {triages && (
            <div>
              <label htmlFor="guidance" className={label}>
                what counts as a small fix
              </label>
              <Textarea
                id="guidance"
                value={triage.guidance}
                onChange={(e) => onChange({ ...triage, guidance: e.target.value })}
              />
            </div>
          )}
          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-4">
              <Button variant="outline" size="sm" onClick={save} busy={saving} disabled={!changed}>
                Save agent
              </Button>
              <span role="status" className="font-mono text-[13px]">
                {error ? (
                  <span className="text-destructive">{error}</span>
                ) : changed ? (
                  <span className="text-marker">not saved</span>
                ) : justSaved ? (
                  <span className="inline-flex animate-card-in items-center gap-1.5 text-success">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    saved
                  </span>
                ) : null}
              </span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Only Admins can change the agent.</p>
          )}
        </fieldset>
      </CardContent>
    </Card>
  );
}
