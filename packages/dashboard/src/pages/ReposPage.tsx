import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Github } from 'lucide-react';
import type { RepoRecord } from '@nudge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { api } from '../api';
import { ConnectRepoForm } from '../components/ConnectRepoForm';
import { SourceStatus } from '../components/SourceStatus';
import { useSession } from '../session';

export function ReposPage({
  repos,
  onRefresh,
}: {
  repos: RepoRecord[];
  onRefresh: () => void;
}) {
  const { isAdmin } = useSession();
  const [selectedId, setSelectedId] = useState(
    repos.find((r) => r.status === 'setting_up')?.id || repos[0]?.id || ''
  );
  // In the URL, so coming back from GitHub reopens the dialog.
  const [params, setParams] = useSearchParams();
  const connectOpen = isAdmin && params.has('connect');
  const setConnectOpen = (open: boolean) => setParams(open ? { connect: '1' } : {}, { replace: true });
  const [error, setError] = useState('');
  const [urlDraft, setUrlDraft] = useState('');

  const selected = repos.find((r) => r.id === selectedId) ?? repos[0];
  const doneCount = selected ? selected.setupSteps.filter((s) => s.done).length : 0;
  const activeStepIdx = selected ? selected.setupSteps.findIndex((s) => !s.done) : -1;

  const toggleStep = async (
    repoId: string,
    stepId: 'agents_md' | 'staging_url',
    done: boolean,
    value?: string
  ) => {
    setError('');
    try {
      await api.updateRepoSetup(repoId, { stepId, done, value });
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-8 py-7 pb-14 max-md:px-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight">Repos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Each repo needs four things before Nudge can fix its UI.
          </p>
        </div>
        {isAdmin && (
          <Button variant="dark" onClick={() => setConnectOpen(true)}>
            <Github className="h-4 w-4" aria-hidden="true" />
            Connect repository
          </Button>
        )}
      </div>

      <Card className="mb-6 overflow-hidden p-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Repository</TableHead>
              <TableHead>Pages it serves</TableHead>
              <TableHead>Source labels</TableHead>
              <TableHead>AGENTS.md</TableHead>
              <TableHead>Tokens</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {repos.map((repo) => {
              const completed = repo.setupSteps.filter((s) => s.done).length;
              return (
                <TableRow
                  key={repo.id}
                  className={cn(
                    'cursor-pointer',
                    selected?.id === repo.id && 'bg-surface-hover'
                  )}
                  onClick={() => {
                    setSelectedId(repo.id);
                    setUrlDraft(repo.urlPatterns[0] || '');
                  }}
                >
                  <TableCell className="font-mono font-medium">{repo.id}</TableCell>
                  <TableCell className="font-mono text-[13px] text-muted-foreground">
                    {repo.urlPatterns[0] || 'No URL yet'}
                  </TableCell>
                  <TableCell>
                    <SourceStatus labels={repo.sourceLabels} />
                  </TableCell>
                  <TableCell className="text-[13px]">
                    {repo.agentsMdFound ? (
                      <span className="font-medium text-success">Found</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Link
                      to={`/repos/${repo.id}/tokens`}
                      className="text-[13px] font-medium underline underline-offset-2"
                    >
                      {repo.tokens.length ? `${repo.tokens.length} tokens` : 'Upload tokens'}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {repo.status === 'ready' ? (
                      <Badge variant="success">
                        <span className="h-[7px] w-[7px] rounded-full bg-success" />
                        Ready
                      </Badge>
                    ) : repo.status === 'setting_up' ? (
                      <Badge variant="marker">
                        <span className="h-[7px] w-[7px] rounded-full bg-marker-dot" />
                        {completed} of 4 steps
                      </Badge>
                    ) : (
                      <Badge variant="queued">
                        <span className="h-[7px] w-[7px] rounded-full bg-stone opacity-55" />
                        Not set up
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {selected && (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[20px]">
              {activeStepIdx === -1 ? 'Setup for' : 'Finish setting up'} <span className="font-mono">{selected.id}</span>
            </CardTitle>
            <div className="flex items-center gap-3">
              <Button variant="outline" size="xs" asChild>
                <Link to={`/repos/${selected.id}/tokens`}>Design tokens</Link>
              </Button>
              <span className="text-[13px] text-muted-foreground">{doneCount} of 4 done</span>
            </div>
          </CardHeader>
          <CardContent>
            {error && !connectOpen && (
              <p role="alert" className="mb-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <fieldset disabled={!isAdmin} className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
              {selected.setupSteps.map((step, i) => {
                const isActive = i === activeStepIdx;
                return (
                  <div
                    key={step.id}
                    className={cn(
                      'flex flex-col gap-2.5 rounded-lg border p-4 transition-all duration-150',
                      isActive ? 'border-2 border-primary bg-card' : 'border-border-subtle bg-surface-warm'
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        // GitHub confirms the first, the extension checks the plugin, and every repo keeps an
                        // address: only AGENTS.md is a box to tick.
                        disabled={
                          step.id === 'staging_url' ||
                          step.id === 'source_plugin' ||
                          (step.id === 'github_app' && selected.codeHost !== null)
                        }
                        onClick={() =>
                          step.id === 'github_app'
                            ? setConnectOpen(true)
                            : step.id === 'agents_md' && toggleStep(selected.id, step.id, !step.done)
                        }
                        aria-label={step.id === 'github_app' ? 'Connect GitHub' : `${step.title}: ${step.done ? 'done' : 'not done'}`}
                        className={cn(
                          'mt-0.5 inline-flex h-5 w-5 flex-none items-center justify-center rounded-sm border text-xs font-semibold',
                          step.done
                            ? 'border-primary bg-primary text-primary-foreground'
                            : isActive
                            ? 'border-primary text-primary'
                            : 'border-input text-muted-foreground'
                        )}
                      >
                        {step.done ? <Check className="h-3 w-3 stroke-[3]" /> : i + 1}
                      </button>
                      <span className="text-sm font-semibold leading-snug">{step.title}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                    {step.codeSnippet && (
                      <pre className="mt-1 overflow-x-auto rounded-md bg-ink p-3 font-mono text-[11px] leading-relaxed text-preview-text">
                        {step.codeSnippet}
                      </pre>
                    )}
                    {step.id === 'source_plugin' && (
                      <div className="mt-auto flex flex-col gap-1 pt-1">
                        <SourceStatus labels={selected.sourceLabels} />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {selected.sourceLabels
                            ? `Last checked on ${selected.sourceLabels.page}`
                            : 'Open your site and press Alt+N. Nudge checks it for you.'}
                        </p>
                      </div>
                    )}
                    {step.id === 'staging_url' && (
                      <div className="mt-auto flex flex-col gap-2 pt-1">
                        <Input
                          value={urlDraft || step.value || ''}
                          onChange={(e) => setUrlDraft(e.target.value)}
                          placeholder="staging.acme.app"
                          aria-label="Address"
                          className="h-9 font-mono text-xs"
                        />
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            toggleStep(
                              selected.id,
                              'staging_url',
                              true,
                              (urlDraft || step.value || '').trim()
                            )
                          }
                        >
                          Save address
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </fieldset>
          </CardContent>
        </Card>
      )}

      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect repository</DialogTitle>
            <DialogDescription>The code behind the pages you want to improve.</DialogDescription>
          </DialogHeader>
          <ConnectRepoForm
            returnTo="/repos?connect=1"
            onConnected={(repo) => {
              setConnectOpen(false);
              setSelectedId(repo.id);
              setUrlDraft('');
              onRefresh();
            }}
            secondary={
              <Button type="button" variant="outline" size="sm" onClick={() => setConnectOpen(false)}>
                Cancel
              </Button>
            }
          />
        </DialogContent>
      </Dialog>
    </main>
  );
}
