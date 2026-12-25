import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardMetrics, RequestRecord } from '@nudge/shared';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NoReposPrompt } from '../components/NoReposPrompt';
import { RequestsBoard } from '../components/RequestsBoard';
import { RequestsList } from '../components/RequestsList';
import { ViewToggle, type RequestsView } from '../components/ViewToggle';
import { api, formatDuration } from '../api';

const VIEW_KEY = 'nudge.requests.view';

export function RequestsPage({ activeRepoId }: { activeRepoId: string }) {
  const [filter, setFilter] = useState<'all' | 'needs_review' | 'mine'>('all');
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    mergedWithoutEditsPct: 0,
    medianRunSec: 0,
    openRequests: 0,
    sentToHuman: 0,
  });
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<RequestsView>(() =>
    localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board'
  );

  const changeView = (next: RequestsView) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .getRequests(activeRepoId, filter)
        .then((res) => {
          if (!active) return;
          setMetrics(res.metrics);
          setRequests(res.requests);
          setError('');
          setLoading(false);
        })
        .catch((err: Error) => {
          if (!active) return;
          setError(err.message);
          setLoading(false);
        });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activeRepoId, filter]);

  return (
    <main className="mx-auto max-w-[1280px] px-8 py-7 pb-14 max-md:px-4">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="font-mono text-xs text-muted-foreground">
          {activeRepoId}
        </span>
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[46px] font-bold leading-[1.06] tracking-tight max-md:text-3xl">
          Small UI fixes, <span className="marker-highlight">off the backlog.</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="needs_review">Needs review</TabsTrigger>
              <TabsTrigger value="mine">Mine</TabsTrigger>
            </TabsList>
          </Tabs>
          <ViewToggle value={view} onChange={changeView} />
        </div>
      </div>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-primary bg-primary p-5 text-primary-foreground">
          <div className="text-[13px] text-primary-foreground opacity-85">Merged without edits</div>
          <div className="mt-2 font-display text-[44px] font-bold leading-none">
            {metrics.mergedWithoutEditsPct}%
          </div>
          <div className="mt-2 text-xs text-primary-foreground opacity-80">The number to watch</div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] text-muted-foreground">Median run</div>
          <div className="mt-2 font-display text-[44px] font-bold leading-none">
            {formatDuration(metrics.medianRunSec)}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">Note sent to PR opened</div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] text-muted-foreground">Open requests</div>
          <div className="mt-2 font-display text-[44px] font-bold leading-none">
            {metrics.openRequests}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">Queued, running or in review</div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] text-muted-foreground">Sent to a person</div>
          <div className="mt-2 font-display text-[44px] font-bold leading-none">
            {metrics.sentToHuman}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">Too big for a nudge</div>
        </Card>
      </section>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Loading requests…</p>
      ) : error && requests.length === 0 ? (
        <p role="alert" className="py-10 text-center text-sm text-destructive">
          {error}
        </p>
      ) : !activeRepoId ? (
        <NoReposPrompt />
      ) : view === 'board' ? (
        <RequestsBoard requests={requests} />
      ) : (
        <RequestsList requests={requests} />
      )}

      <p className="mt-5 text-[13px] text-muted-foreground">
        Every run follows <span className="font-mono">AGENTS.md</span>, must pass lint and
        typecheck, and opens a PR. Nothing merges by itself.{' '}
        <Link to="/rules" className="font-medium underline underline-offset-2">
          Edit rules
        </Link>
      </p>
    </main>
  );
}
