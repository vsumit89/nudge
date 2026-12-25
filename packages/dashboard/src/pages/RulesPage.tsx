import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { HarnessProviderId, HarnessProviderMeta, RepoRecord } from '@nudge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { useSession } from '../session';

export function RulesPage({
  repo,
  onSaved,
}: {
  repo: RepoRecord | undefined;
  onSaved: () => void;
}) {
  const { isAdmin } = useSession();
  const [error, setError] = useState('');
  const [rules, setRules] = useState(repo?.rules);
  const [providers, setProviders] = useState<HarnessProviderMeta[]>([]);
  const [allowedDraft, setAllowedDraft] = useState('');
  const [blockedDraft, setBlockedDraft] = useState('');
  const [savedAt, setSavedAt] = useState<number>(0);

  useEffect(() => {
    setRules(repo?.rules);
    setSavedAt(0);
    setError('');
  }, [repo?.id]);

  useEffect(() => {
    api
      .getHarnesses()
      .then((res) => setProviders(res.providers))
      .catch(() => {});
  }, []);

  if (!repo || !rules) {
    return (
      <main className="mx-auto max-w-[1280px] px-8 py-12 text-muted-foreground">
        Select a repository to edit rules.
      </main>
    );
  }

  const handleSave = async () => {
    setError('');
    try {
      await api.updateRules(repo.id, rules);
      setSavedAt(Date.now());
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const addAllowed = () => {
    const val = allowedDraft.trim();
    if (!val || rules.allowedPaths.includes(val)) return;
    setRules({ ...rules, allowedPaths: [...rules.allowedPaths, val] });
    setAllowedDraft('');
  };

  const addBlocked = () => {
    const val = blockedDraft.trim();
    if (!val || rules.blockedPaths.includes(val)) return;
    setRules({ ...rules, blockedPaths: [...rules.blockedPaths, val] });
    setBlockedDraft('');
  };

  return (
    <main className="mx-auto max-w-[1280px] px-8 py-7 pb-14 max-md:px-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight">Rules</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The harness enforces these on every run. The agent can&apos;t change them.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {savedAt > 0 && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
              <Check className="h-4 w-4" />
              Saved
            </span>
          )}
          {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
          {isAdmin ? (
            <Button onClick={handleSave}>Save rules</Button>
          ) : (
            <span className="text-sm text-muted-foreground">Only Admins can change rules.</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <fieldset disabled={!isAdmin} className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">What the agent may change</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Allowed paths</div>
                <div className="flex flex-wrap items-center gap-2">
                  {rules.allowedPaths.map((p) => (
                    <Badge key={p} variant="violet" className="gap-1.5 font-mono">
                      {p}
                      <button
                        type="button"
                        aria-label={`Remove ${p}`}
                        onClick={() =>
                          setRules({
                            ...rules,
                            allowedPaths: rules.allowedPaths.filter((x) => x !== p),
                          })
                        }
                        className="opacity-70 transition-opacity hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={allowedDraft}
                      onChange={(e) => setAllowedDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAllowed())}
                      placeholder="Add path…"
                      className="h-8 w-36 rounded-md font-mono text-xs"
                    />
                    <Button variant="outline" size="xs" onClick={addAllowed}>
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Never touch</div>
                <div className="flex flex-wrap items-center gap-2">
                  {rules.blockedPaths.map((p) => (
                    <Badge key={p} variant="danger" className="gap-1.5 font-mono">
                      {p}
                      <button
                        type="button"
                        aria-label={`Remove ${p}`}
                        onClick={() =>
                          setRules({
                            ...rules,
                            blockedPaths: rules.blockedPaths.filter((x) => x !== p),
                          })
                        }
                        className="opacity-70 transition-opacity hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={blockedDraft}
                      onChange={(e) => setBlockedDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addBlocked())}
                      placeholder="Add path…"
                      className="h-8 w-36 rounded-md font-mono text-xs"
                    />
                    <Button variant="outline" size="xs" onClick={addBlocked}>
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Limits</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                {[
                  { key: 'maxFiles', label: 'Files changed' },
                  { key: 'maxLines', label: 'Lines changed' },
                  { key: 'maxTries', label: 'Tries per run' },
                  { key: 'maxMinutes', label: 'Time limit (min)' },
                ].map(({ key, label }) => (
                  <div key={key}>
                    <label className="mb-1.5 block text-xs text-muted-foreground">{label}</label>
                    <Input
                      type="number"
                      min={1}
                      value={rules.limits[key as keyof typeof rules.limits]}
                      onChange={(e) =>
                        setRules({
                          ...rules,
                          limits: {
                            ...rules.limits,
                            [key]: Number.parseInt(e.target.value, 10) || 1,
                          },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Over a limit, the run stops and the request goes to a person.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Checks before a PR opens</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {rules.checks.map((chk) => (
                <label key={chk.id} className="flex cursor-pointer items-center gap-3 text-sm">
                  <Checkbox
                    checked={chk.enabled}
                    onCheckedChange={(checked) =>
                      setRules({
                        ...rules,
                        checks: rules.checks.map((c) =>
                          c.id === chk.id ? { ...c, enabled: Boolean(checked) } : c
                        ),
                      })
                    }
                  />
                  <span>{chk.label}</span>
                  {chk.command && (
                    <span className="font-mono text-xs text-muted-foreground">{chk.command}</span>
                  )}
                </label>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[16px]">Triage &amp; swappable worker</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-xs text-muted-foreground">
                  What counts as a small fix
                </label>
                <Textarea
                  value={rules.triage.guidance}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      triage: { ...rules.triage, guidance: e.target.value },
                    })
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">
                    Worker / harness
                  </label>
                  <Select
                    value={rules.triage.workerProvider}
                    onValueChange={(v) =>
                      setRules({
                        ...rules,
                        triage: {
                          ...rules.triage,
                          workerProvider: v as HarnessProviderId,
                        },
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {providers.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} {p.status === 'planned' ? '(later)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">Triage model</label>
                  <Select
                    value={rules.triage.triageModel}
                    onValueChange={(v) =>
                      setRules({ ...rules, triage: { ...rules.triage, triageModel: v } })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Claude Haiku">Claude Haiku</SelectItem>
                      <SelectItem value="Gemini Flash">Gemini Flash</SelectItem>
                      <SelectItem value="GPT-4o mini">GPT-4o mini</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-muted-foreground">Agent model</label>
                  <Select
                    value={rules.triage.agentModel}
                    onValueChange={(v) =>
                      setRules({ ...rules, triage: { ...rules.triage, agentModel: v } })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Claude Sonnet">Claude Sonnet</SelectItem>
                      <SelectItem value="Claude Opus">Claude Opus</SelectItem>
                      <SelectItem value="Codex">Codex</SelectItem>
                      <SelectItem value="Gemini Pro">Gemini Pro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border-row pt-3">
                {providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setRules({
                        ...rules,
                        triage: { ...rules.triage, workerProvider: p.id },
                      })
                    }
                    className={cn(
                      'rounded-lg border px-3 py-2 text-left text-xs transition-all duration-150 active:scale-[0.98]',
                      rules.triage.workerProvider === p.id
                        ? 'border-primary bg-primary-tint text-primary-dark'
                        : 'border-border-subtle bg-surface-warm text-foreground hover:bg-surface-hover'
                    )}
                  >
                    <div className="font-semibold">{p.name}</div>
                    <div className="font-mono text-[10.5px] opacity-75">{p.commandHint}</div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </fieldset>

        <Card className="h-fit border-preview-border bg-preview-bg text-preview-text">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <span className="font-mono text-xs font-medium text-preview-text">AGENTS.md</span>
            <span className="text-xs text-violet-border-soft">Edit in GitHub</span>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-preview-text">
              {rules.agentsMdPreview}
            </pre>
            <p className="mt-4 border-t border-preview-border pt-3 text-xs leading-relaxed text-preview-muted">
              Read from the repo on every run. Nudge adds the rules on the left as extra
              instructions, and the harness checks them after.
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
