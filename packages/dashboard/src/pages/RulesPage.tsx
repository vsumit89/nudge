import { useState } from 'react';
import { Check } from 'lucide-react';
import type { RepoRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { forgetInThisBrowser } from '@/lib/local-rules';
import { configLines, pageRules, type PageRules, type RulesDraft } from '@/lib/rules';
import { api } from '../api';
import { AgentsPanel } from '../components/AgentsPanel';
import { LimitsPanel } from '../components/LimitsPanel';
import { PathList } from '../components/PathList';
import { RulesConfig } from '../components/RulesConfig';
import { TabIntro } from '../components/TabIntro';
import { useSession } from '../session';

/** How the agent works on one repo. */
export function RulesPage({
  repo,
  draft,
  onDraft,
  onSaved,
}: {
  repo: RepoRecord;
  draft: RulesDraft | null;
  onDraft: (next: RulesDraft | null) => void;
  onSaved: () => Promise<void>;
}) {
  const { isAdmin } = useSession();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const saved = pageRules(repo);
  const rules = draft?.rules ?? saved;
  const lines = configLines(rules, saved);
  const changed = lines.filter((l) => l.changed).length;

  const change = (next: PageRules) => {
    onDraft({ rules: next, agentsMdBefore: draft?.agentsMdBefore ?? repo.agentsMd });
    setJustSaved(false);
  };

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      const { agentsMd, ...rest } = rules;
      const wrote = draft && agentsMd !== draft.agentsMdBefore;
      await api.updateRules(repo.id, { ...rest, ...(wrote && { agentsMd, agentsMdBefore: draft.agentsMdBefore }) });
      forgetInThisBrowser(repo.id);
      await onSaved();
      onDraft(null);
      setJustSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <TabIntro
        actions={
          isAdmin ? (
            <>
              <span role="status" className="font-mono text-[13px]">
                {error ? (
                  <span className="text-destructive">{error}</span>
                ) : changed ? (
                  <span className="text-marker">{changed} not saved</span>
                ) : justSaved ? (
                  <span className="inline-flex animate-card-in items-center gap-1.5 text-success">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    saved
                  </span>
                ) : (
                  <span className="text-muted-foreground">no changes</span>
                )}
              </span>
              <Button className="shadow-press" onClick={save} busy={saving}>
                Save rules
              </Button>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Only Admins can change rules.</span>
          )
        }
      >
        How the agent works on this repo. Other repos have their own rules.
      </TabIntro>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <AgentsPanel repo={repo} text={rules.agentsMd} readOnly={!isAdmin} onChange={(agentsMd) => change({ ...rules, agentsMd })} />

          <fieldset disabled={!isAdmin} className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Paths</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <PathList
                label="The agent may change"
                paths={rules.allowedPaths}
                onChange={(allowedPaths) => change({ ...rules, allowedPaths })}
              />
              <PathList
                label="Never touch"
                blocked
                paths={rules.blockedPaths}
                onChange={(blockedPaths) => change({ ...rules, blockedPaths })}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Checks before a pull request opens</CardTitle>
            </CardHeader>
            {rules.checks.map((chk) => (
              <label
                key={chk.id}
                className="flex cursor-pointer items-center gap-3 border-b border-line-row px-[18px] py-3 text-sm transition-colors last:border-b-0 hover:bg-secondary"
              >
                <Checkbox
                  checked={chk.enabled}
                  onCheckedChange={(checked) =>
                    change({
                      ...rules,
                      checks: rules.checks.map((c) => (c.id === chk.id ? { ...c, enabled: Boolean(checked) } : c)),
                    })
                  }
                />
                <span className="flex-1">{chk.label}</span>
                {chk.command && <span className="font-mono text-xs text-muted-foreground">{chk.command}</span>}
              </label>
            ))}
          </Card>
          </fieldset>
        </div>

        <div className="flex flex-col gap-6">
          <fieldset disabled={!isAdmin} className="min-w-0">
            <LimitsPanel limits={rules.limits} saved={saved.limits} onChange={(limits) => change({ ...rules, limits })} />
          </fieldset>
          <RulesConfig lines={lines} />
        </div>
      </div>
    </>
  );
}
