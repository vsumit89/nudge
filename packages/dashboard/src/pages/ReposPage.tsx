import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { ConnectRepoForm } from '../components/ConnectRepoForm';
import { NoReposPrompt } from '../components/NoReposPrompt';
import { Page } from '../components/Page';
import { PageTitle } from '../components/PageTitle';
import { REPO_COLUMNS, RepoRow } from '../components/RepoRow';
import { useSession } from '../session';

type Show = 'all' | 'setup' | 'ready';

const isReady = (repo: RepoRecord) => repo.setupSteps.every((s) => s.done);

export function ReposPage({
  repos,
  onRefresh,
}: {
  repos: RepoRecord[];
  onRefresh: () => Promise<void>;
}) {
  const { isAdmin } = useSession();
  const navigate = useNavigate();
  const [show, setShow] = useState<Show>('all');
  // In the URL, so coming back from GitHub reopens the dialog.
  const [params, setParams] = useSearchParams();
  const connectOpen = isAdmin && params.has('connect');
  const setConnectOpen = (open: boolean) => setParams(open ? { connect: '1' } : {}, { replace: true });

  const shown = repos.filter((r) => show === 'all' || isReady(r) === (show === 'ready'));

  return (
    <Page>
      <PageTitle
        title="Repos"
        actions={
          isAdmin &&
          repos.length > 0 && (
            <Button className="shadow-press" onClick={() => setConnectOpen(true)}>
              Connect repository
            </Button>
          )
        }
      >
        Open a repo to see its requests, write its rules, add its design tokens and finish its setup.
      </PageTitle>

      {repos.length === 0 ? (
        <NoReposPrompt />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3.5">
            <Tabs value={show} onValueChange={(v) => setShow(v as Show)}>
              <TabsList aria-label="Show">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="setup">Needs setup</TabsTrigger>
                <TabsTrigger value="ready">Ready</TabsTrigger>
              </TabsList>
            </Tabs>
            <span className="font-mono text-[13px] text-muted-foreground">
              {repos.length} {repos.length === 1 ? 'repo' : 'repos'} connected
            </span>
          </div>
          <div className="border border-border">
            <div
              aria-hidden="true"
              className={cn(REPO_COLUMNS, 'border-b border-line-soft py-2.5 font-mono text-xs text-muted-foreground')}
            >
              <span>repository</span>
              <span className="max-md:hidden">pages it serves</span>
              <span className="max-lg:hidden">source labels</span>
              <span className="max-md:hidden">tokens</span>
              <span>setup</span>
            </div>
            <ul aria-label="Repositories">
              {shown.map((repo) => (
                <RepoRow key={repo.id} repo={repo} />
              ))}
            </ul>
            {shown.length === 0 && (
              <p className="px-[18px] py-5 text-sm text-muted-foreground">
                {show === 'ready' ? 'No repo is ready yet.' : 'Every repo is ready.'}
              </p>
            )}
          </div>
        </>
      )}

      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect repository</DialogTitle>
            <DialogDescription>The code behind the pages you want to improve.</DialogDescription>
          </DialogHeader>
          <ConnectRepoForm
            returnTo="/repos?connect=1"
            onConnected={(repo) => void onRefresh().then(() => navigate(`/repos/${repo.id}/setup`))}
            secondary={
              <Button type="button" variant="outline" size="sm" onClick={() => setConnectOpen(false)}>
                Cancel
              </Button>
            }
          />
        </DialogContent>
      </Dialog>
    </Page>
  );
}
