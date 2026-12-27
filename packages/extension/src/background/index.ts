import { CreateRequest, type MeResponse, type ResolveRepoResponse, type Token } from '@nudge/shared';
import { API_URL, DASHBOARD_URL } from '../address';

async function getApiUrl(): Promise<string> {
  const stored = await chrome.storage.local.get('nudgeApiUrl');
  return (stored.nudgeApiUrl as string) || API_URL;
}

/** Sends the Nudge session cookie from the dashboard sign-in. */
const withSession: RequestInit = { credentials: 'include' };

/** The person has to do something in the dashboard before they can use Nudge. */
class GateError extends Error {
  constructor(readonly gate: 'signed_out' | 'no_org') {
    super(gate === 'signed_out' ? 'Sign in to Nudge first.' : 'Finish setting up Nudge first.');
  }
}

async function checkAccess(res: Response): Promise<void> {
  if (res.status === 401) throw new GateError('signed_out');
  if (res.status === 403 && (await res.clone().json().catch(() => null))?.code === 'no_org') throw new GateError('no_org');
}

async function getMe(): Promise<MeResponse | null> {
  const res = await fetch(`${await getApiUrl()}/v1/me`, withSession);
  return res.ok ? ((await res.json()) as MeResponse) : null;
}

/** Opens the dashboard's Google sign-in, and remembers which tab to come back to. */
async function signIn(backTo: number | undefined): Promise<void> {
  const tab = await chrome.tabs.create({ url: `${DASHBOARD_URL}/api/v1/auth/google/start?next=/` });
  await chrome.storage.session.set({ signIn: { tab: tab.id, backTo } });
}

// Google sends the sign-in tab to the dashboard. Then we're done with it: close it, and turn Nudge on where they were.
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== 'complete' || !tab.url?.startsWith(`${DASHBOARD_URL}/`)) return;
  const { signIn: flow } = (await chrome.storage.session.get('signIn')) as { signIn?: { tab: number; backTo?: number } };
  if (flow?.tab !== tabId) return;
  const me = await getMe().catch(() => null);
  if (!me) return; // cancelled or failed: the page says why, and they can try again there
  await chrome.storage.session.remove('signIn');
  if (!me.org || flow.backTo === undefined) return; // new here: let them set up first
  const back = await chrome.tabs.update(flow.backTo, { active: true }).catch(() => undefined);
  if (!back) return; // that tab was closed
  await chrome.tabs.remove(tabId);
  chrome.tabs.sendMessage(flow.backTo, { type: 'NUDGE_SIGNED_IN' }).catch(() => {});
});

async function resolveRepo(url: string): Promise<ResolveRepoResponse> {
  const base = await getApiUrl();
  const res = await fetch(`${base}/v1/repos/resolve?url=${encodeURIComponent(url)}`, withSession);
  await checkAccess(res);
  if (!res.ok) throw new Error('Could not resolve repo');
  return (await res.json()) as ResolveRepoResponse;
}

async function fetchRepoTokens(repoId: string): Promise<Token[]> {
  const base = await getApiUrl();
  const res = await fetch(`${base}/v1/repos/${repoId}/tokens`, withSession);
  if (!res.ok) return [];
  const data = (await res.json()) as { tokens: Token[] };
  return data.tokens ?? [];
}

/** Keeps the repo's "Source labels" status in the dashboard up to date. Never holds up the person using Nudge. */
async function reportLabels(repoId: string, pageUrl: string, found: boolean): Promise<void> {
  const base = await getApiUrl();
  await fetch(`${base}/v1/repos/${repoId}/source-check`, {
    ...withSession,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pageUrl, found }),
  }).catch(() => {});
}

async function uploadScreenshot(tabId?: number): Promise<string> {
  const base = await getApiUrl();
  const metaRes = await fetch(`${base}/v1/uploads`, {
    ...withSession,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType: 'image/png' }),
  });
  await checkAccess(metaRes);
  if (!metaRes.ok) throw new Error('Could not upload the screenshot');
  const meta = (await metaRes.json()) as { key: string; url: string };

  if (tabId !== undefined) {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
      const blob = await fetch(dataUrl).then((r) => r.blob());
      await fetch(meta.url, {
        ...withSession,
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: blob,
      });
    } catch {
      // Fallback gracefully when captureVisibleTab is restricted
    }
  }
  return meta.key;
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-nudge') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'NUDGE_TOGGLE' }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'NUDGE_GET_CONTEXT') {
        const pageUrl = msg.pageUrl || sender.tab?.url || '';
        const resolved = await resolveRepo(pageUrl);
        if (resolved.repo && typeof msg.labelled === 'boolean') void reportLabels(resolved.repo.id, pageUrl, msg.labelled);
        const [tokens, me] = await Promise.all([
          resolved.repo ? fetchRepoTokens(resolved.repo.id) : [],
          getMe().catch(() => null),
        ]);
        const role = me?.org?.role;
        sendResponse({ ok: true, resolved, tokens, apiUrl: await getApiUrl(), seesFiles: role === 'Reviewer' || role === 'Admin' });
      } else if (msg.type === 'NUDGE_SUBMIT_REQUEST') {
        const base = await getApiUrl();
        const screenshotKey = await uploadScreenshot(sender.tab?.id);
        const candidate = { ...msg.payload, screenshotKey };
        const parsed = CreateRequest.safeParse(candidate);
        if (!parsed.success) {
          sendResponse({ ok: false, error: 'Payload validation failed', issues: parsed.error.issues });
          return;
        }
        const idempotencyKey = `nudge_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        const res = await fetch(`${base}/v1/requests`, {
          ...withSession,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(parsed.data),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: res.statusText }));
          sendResponse({ ok: false, error: err.error || 'Submit failed' });
          return;
        }
        const result = (await res.json()) as {
          requestId: string;
          runId: string;
          requestNumber: number;
          request?: { status: string };
        };
        await chrome.storage.local.set({ activeRun: { requestId: result.requestId, runId: result.runId } });

        if (sender.tab?.windowId) {
          await chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
        }
        sendResponse({ ok: true, requestNumber: result.requestNumber, waits: result.request?.status === 'awaiting_approval' });
      } else if (msg.type === 'NUDGE_GET_ME') {
        sendResponse({ ok: true, me: await getMe() });
      } else if (msg.type === 'NUDGE_SIGN_IN') {
        await signIn(sender.tab?.id ?? msg.tabId);
        sendResponse({ ok: true });
      } else if (msg.type === 'NUDGE_OPEN_SETUP') {
        await chrome.tabs.create({ url: `${DASHBOARD_URL}/onboarding` });
        sendResponse({ ok: true });
      } else if (msg.type === 'NUDGE_OPEN_SIDE_PANEL') {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.windowId) {
          await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
        }
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: (err as Error).message, gate: err instanceof GateError ? err.gate : undefined });
    }
  })();
  return true;
});
