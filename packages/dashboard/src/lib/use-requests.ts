import { useState } from 'react';
import type { DashboardMetrics, RequestRecord, RequestsListResponse } from '@nudge/shared';
import { api } from '../api';
import { useLive } from './use-live';

export type RequestFilter = 'all' | 'needs_review' | 'mine';

/** One repo's requests, or everyone's when repoId is empty, kept up to date while the page is open. */
export function useRequests(repoId: string) {
  const [filter, setFilter] = useState<RequestFilter>('all');
  const [metrics, setMetrics] = useState<{ repoId: string; values: DashboardMetrics } | null>(null);
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [everything, setEverything] = useState<RequestRecord[]>([]); // the top of the page stays put while people filter
  const [loaded, setLoaded] = useState(''); // the repo and filter now on screen
  const [error, setError] = useState('');
  const wanted = `${repoId} ${filter}`;

  const show = (res: RequestsListResponse) => {
    setMetrics({ repoId, values: res.metrics });
    setRequests(res.requests);
    if (filter === 'all') setEverything(res.requests);
    setError('');
    setLoaded(wanted);
  };

  useLive(`/v1/requests/stream?${new URLSearchParams({ repo: repoId, filter })}`, { requests: show }, () => {
    // An ordinary call says why the stream was refused, and goes to the login page if they're signed out.
    api
      .getRequests(repoId, filter)
      .then(show)
      .catch((err: Error) => {
        setError(err.message);
        setLoaded(wanted);
      });
  });

  return {
    filter,
    setFilter,
    requests,
    error,
    /** Nothing to show yet. */
    starting: !loaded,
    /** Another repo or filter is on its way. */
    changing: loaded !== wanted,
    metrics: metrics?.repoId === repoId ? metrics.values : null,
    everything: everything.filter((r) => !repoId || r.repoId === repoId),
  };
}

export type RequestQueue = ReturnType<typeof useRequests>;
