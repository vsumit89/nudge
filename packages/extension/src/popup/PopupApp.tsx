import { useEffect, useState } from 'react';
import type { MeResponse, RequestRecord, ResolveRepoResponse } from '@nudge/shared';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { SetupCheck } from './SetupCheck';
import { TooBig } from './TooBig';

/** The tab the popup was opened over. */
const withTab = (use: (tab: chrome.tabs.Tab | undefined) => void) =>
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => use(tabs[0]));

export function PopupApp() {
  const [me, setMe] = useState<MeResponse | null | 'loading' | 'offline'>('loading');
  const [resolved, setResolved] = useState<ResolveRepoResponse | null | 'loading'>('loading');
  const [pageHost, setPageHost] = useState('');
  const [tooBig, setTooBig] = useState<RequestRecord | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [stuck, setStuck] = useState<'' | 'refresh' | 'blocked'>('');

  useEffect(() => {
    withTab((tab) => {
      const url = tab?.url || '';
      try {
        setPageHost(new URL(url).host || url);
      } catch {
        setPageHost('this page');
      }
      chrome.runtime.sendMessage({ type: 'NUDGE_GET_CONTEXT', pageUrl: url }, (res) =>
        setResolved(res?.ok ? res.resolved : null)
      );
    });
    chrome.runtime.sendMessage({ type: 'NUDGE_GET_ME' }, (res) => setMe(res?.ok ? res.me : 'offline'));
    chrome.storage.local.get('lastNeedsHuman', (data) => {
      if (data.lastNeedsHuman) setTooBig(data.lastNeedsHuman as RequestRecord);
    });
  }, []);

  const startAnnotating = () =>
    withTab(async (tab) => {
      try {
        await chrome.tabs.sendMessage(tab!.id!, { type: 'NUDGE_TOGGLE', force: true });
        window.close();
      } catch {
        // No Nudge in that page: it was open before Nudge was installed or updated, or it's the browser's own page.
        setStuck(/^(https?|file):/.test(tab?.url ?? '') ? 'refresh' : 'blocked');
      }
    });

  const refreshPage = () =>
    withTab(async (tab) => {
      if (tab?.id) await chrome.tabs.reload(tab.id);
      window.close();
    });

  const signIn = () => {
    setSigningIn(true);
    withTab((tab) => chrome.runtime.sendMessage({ type: 'NUDGE_SIGN_IN', tabId: tab?.id }, () => window.close()));
  };

  const dismiss = () => {
    chrome.storage.local.remove('lastNeedsHuman');
    setTooBig(null);
  };

  const user = me && typeof me === 'object' ? me.user : null;
  const repo = resolved && typeof resolved === 'object' ? resolved.repo : null;

  if (user && tooBig) {
    return (
      <TooBig
        request={tooBig}
        onDismiss={dismiss}
        onSplit={() => {
          dismiss();
          startAnnotating();
        }}
      />
    );
  }

  return (
    <main className="popup">
      <header className="bar">
        <Logo />
        <span className="mono">Alt+N</span>
      </header>
      <div className="pad stack">
        <h1>
          Point at it.
          <br />
          <span style={{ color: 'var(--color-violet-text)' }}>Nudge fixes it.</span>
        </h1>
        <p className="muted">
          Mark a small UI problem on any staging page. An agent opens a pull request that follows your team&apos;s code.
        </p>
      </div>
      <ul className="checks" style={{ padding: 0, gap: 0, listStyle: 'none' }}>
        {me === 'loading' ? (
          <SetupCheck state="busy" title="Checking who you are">
            One moment.
          </SetupCheck>
        ) : me === 'offline' ? (
          <SetupCheck state="todo" title="Can't reach Nudge">
            Is the Nudge API running?
          </SetupCheck>
        ) : user ? (
          <SetupCheck state="done" title={`Signed in as ${user.name}`}>
            {user.email}
          </SetupCheck>
        ) : (
          <SetupCheck state="todo" title="Sign in">
            You need an account to leave notes.
          </SetupCheck>
        )}
        {resolved === 'loading' ? (
          <SetupCheck state="busy" title="Finding this page's repo">
            {pageHost || 'One moment.'}
          </SetupCheck>
        ) : (
          <SetupCheck state={repo ? 'done' : 'todo'} title={repo ? `This page belongs to ${repo.id}` : 'No repo for this page yet'}>
            {repo || !user ? pageHost : `Add ${pageHost} under Repos in Nudge.`}
          </SetupCheck>
        )}
        <SetupCheck state={3} title="Try it">
          Press <span className="kbd">Alt</span> <span className="kbd">N</span>, click anything that looks off, and say
          what should change.
        </SetupCheck>
      </ul>
      <div className="pad stack">
        {stuck && (
          <p role="alert" className="alert">
            {stuck === 'refresh'
              ? 'This page was open before Nudge was updated. Refresh it, then press Alt+N.'
              : "Nudge can't run on this page. Open your site and try again."}
          </p>
        )}
        <Button
          main
          onClick={stuck === 'refresh' ? refreshPage : user ? startAnnotating : signIn}
          busy={me === 'loading' || signingIn}
          disabled={me === 'offline'}
        >
          {me === 'loading' ? 'Checking…' : me === null ? 'Continue with Google' : stuck === 'refresh' ? 'Refresh this page' : 'Start annotating'}
        </Button>
        <p className="mono">Good for spacing, colour, text and swapping components. Bigger changes go to a person.</p>
      </div>
    </main>
  );
}
