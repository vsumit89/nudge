import type {
  CodeHostInfo,
  HarnessProviderMeta,
  MemberRole,
  MembersResponse,
  MeResponse,
  OrgSettings,
  PendingInvite,
  RepoRecord,
  RequestRecord,
  RequestsListResponse,
  RawToken,
} from '@nudge/shared';

export const API_BASE = '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    // The session ended while the app was open (signed out elsewhere, expired).
    if (res.status === 401 && url !== '/v1/me') {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/login?next=${encodeURIComponent(next)}`);
    }
    throw new ApiError(err.error || `Request failed (${res.status})`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const googleSignInUrl = (next: string) =>
  `${API_BASE}/v1/auth/google/start?next=${encodeURIComponent(next)}`;

/** Leaves for the code host and comes back to `next`. With `install`, straight to choosing repos there. */
export const connectHostUrl = (host: string, next: string, install = false) =>
  `${API_BASE}/v1/${host}/start?next=${encodeURIComponent(next)}${install ? '&install=true' : ''}`;

export const api = {
  getMe: () => requestJson<MeResponse>('/v1/me'),
  signOut: () => requestJson<void>('/v1/auth/logout', { method: 'POST' }),
  createOrg: (payload: { name: string }) =>
    requestJson<{ id: string; name: string }>('/v1/orgs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  activateOrg: (id: string) => requestJson<void>(`/v1/orgs/${id}/activate`, { method: 'POST' }),
  acceptInvite: (id: string) => requestJson<void>(`/v1/invites/${id}/accept`, { method: 'POST' }),
  getMembers: () => requestJson<MembersResponse>('/v1/members'),
  updateMember: (id: string, role: MemberRole) =>
    requestJson<void>(`/v1/members/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  removeMember: (id: string) => requestJson<void>(`/v1/members/${id}`, { method: 'DELETE' }),
  cancelInvite: (id: string) => requestJson<void>(`/v1/members/invites/${id}`, { method: 'DELETE' }),
  cancelRun: (id: string) => requestJson<void>(`/v1/runs/${id}/cancel`, { method: 'POST' }),
  /** Fails with 409 if someone else answered first. */
  answerRun: (id: string, questionId: string, text: string) =>
    requestJson<{ requestId: string; runId: string }>(`/v1/runs/${id}/answer`, {
      method: 'POST',
      body: JSON.stringify({ questionId, text }),
    }),
  /** Starts a run a Requester asked for. Reviewers and Admins only. */
  approveRun: (id: string) => requestJson<{ requestId: string; runId: string }>(`/v1/runs/${id}/approve`, { method: 'POST' }),
  getRepos: () => requestJson<{ repos: RepoRecord[] }>('/v1/repos'),
  getCodeHosts: () => requestJson<{ hosts: CodeHostInfo[] }>('/v1/code-hosts'),
  createRepo: (payload: {
    id: string;
    stagingUrl: string;
    connection?: { host: string; connectionId: string };
  }) =>
    requestJson<RepoRecord>('/v1/repos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRepoSetup: (
    repoId: string,
    payload: { stepId: 'github_app' | 'staging_url'; done: boolean; value?: string }
  ) =>
    requestJson<RepoRecord>(`/v1/repos/${repoId}/setup`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  /** Saves the whole list. baseId is the version it was changed from, so nobody's work is overwritten. */
  saveTokens: (
    repoId: string,
    payload: { tokens: RawToken[]; baseId?: string; kind?: 'json' | 'css'; fileName?: string }
  ) => requestJson<void>(`/v1/repos/${repoId}/tokens`, { method: 'PUT', body: JSON.stringify(payload) }),
  /** agentsMdBefore is the text it was changed from, so nobody's writing is overwritten. */
  updateRules: (
    repoId: string,
    rules: Partial<RepoRecord['rules']> & { agentsMd?: string; agentsMdBefore?: string }
  ) =>
    requestJson<RepoRecord>(`/v1/repos/${repoId}/rules`, {
      method: 'PATCH',
      body: JSON.stringify(rules),
    }),
  /** The AGENTS.md that's in the repo itself. Null if it has none. */
  getAgentsMdFile: (repoId: string) => requestJson<{ text: string | null }>(`/v1/repos/${repoId}/agents-md-file`),
  getRequests: (repoId: string, filter: 'all' | 'needs_review' | 'mine') => {
    const params = new URLSearchParams();
    if (repoId) params.set('repo', repoId);
    if (filter !== 'all') params.set('filter', filter);
    return requestJson<RequestsListResponse>(`/v1/requests?${params.toString()}`);
  },
  getRequest: (id: string) => requestJson<RequestRecord>(`/v1/requests/${id}`),
  rerunRequest: (id: string) =>
    requestJson<{ requestId: string; runId: string }>(`/v1/requests/${id}/rerun`, {
      method: 'POST',
    }),
  addFollowup: (id: string, text: string) =>
    requestJson<{ requestId: string; runId: string }>(`/v1/requests/${id}/followups`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  mergeRequest: (id: string) =>
    requestJson<RequestRecord>(`/v1/requests/${id}/merge`, {
      method: 'POST',
    }),
  getHarnesses: () =>
    requestJson<{ defaultProvider: string; providers: HarnessProviderMeta[] }>('/v1/harnesses'),
  getSettings: () => requestJson<OrgSettings>('/v1/settings'),
  updateSettings: (patch: Partial<OrgSettings>) =>
    requestJson<OrgSettings>('/v1/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  inviteMember: (payload: { email: string; role: MemberRole }) =>
    requestJson<PendingInvite>('/v1/members/invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}
