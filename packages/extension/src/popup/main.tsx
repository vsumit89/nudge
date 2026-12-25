import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { MeResponse, RequestRecord, ResolveRepoResponse } from '@nudge/shared';

function PopupApp() {
  const [resolved, setResolved] = useState<ResolveRepoResponse | null>(null);
  const [me, setMe] = useState<MeResponse | null | 'loading' | 'offline'>('loading');
  const [pageHost, setPageHost] = useState('');
  const [tooBigReq, setTooBigReq] = useState<RequestRecord | null>(null);

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const url = tabs[0]?.url || '';
      try {
        setPageHost(new URL(url).host || url);
      } catch {
        setPageHost('this page');
      }
      chrome.runtime.sendMessage({ type: 'NUDGE_GET_CONTEXT', pageUrl: url }, (res) => {
        if (res?.ok) setResolved(res.resolved);
      });
    });

    chrome.runtime.sendMessage({ type: 'NUDGE_GET_ME' }, (res) => setMe(res?.ok ? res.me : 'offline'));

    chrome.storage.local.get('lastNeedsHuman', (data) => {
      if (data.lastNeedsHuman) setTooBigReq(data.lastNeedsHuman as RequestRecord);
    });
  }, []);

  const startAnnotating = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'NUDGE_TOGGLE', force: true }).catch(() => {});
      }
      window.close();
    });
  };

  const signIn = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.runtime.sendMessage({ type: 'NUDGE_SIGN_IN', tabId: tabs[0]?.id }, () => window.close());
    });
  };

  const user = me && typeof me === 'object' ? me.user : null;

  if (user && tooBigReq) {
    return (
      <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 18 }}>
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: 'var(--radius-pin)',
                background: 'var(--color-violet)',
                display: 'inline-block',
              }}
            />
            nudge
          </span>
          <span style={{ fontSize: 12, color: 'var(--color-stone)' }}>
            Request #{tooBigReq.number}
          </span>
        </div>

        <span
          style={{
            alignSelf: 'flex-start',
            fontSize: 12,
            fontWeight: 500,
            padding: '4px 10px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-paper)',
            color: 'var(--color-stone)',
          }}
        >
          Sent to a person
        </span>

        <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.15 }}>
          This is bigger than a nudge
        </h1>
        <p style={{ margin: 0, color: 'var(--color-stone)', lineHeight: 1.5 }}>
          {tooBigReq.triage?.reason ||
            'Your notes ask for a larger change across multiple areas.'}
        </p>

        <div
          style={{
            border: '1px solid var(--color-line)',
            borderRadius: 'var(--radius-lg)',
            padding: 14,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-stone)', marginBottom: 6 }}>
            Why
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
            {(tooBigReq.triage?.reasons ?? ['Exceeds the allowed file limit for one run.']).map(
              (r, i) => (
                <li key={i}>{r}</li>
              )
            )}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => {
            window.open(`http://localhost:5183/requests/${tooBigReq.id}`, '_blank');
          }}
          style={{
            height: 44,
            borderRadius: 'var(--radius-md)',
            border: 0,
            background: 'var(--color-violet)',
            color: 'var(--color-surface)',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          Create a ticket for the team
        </button>
        <button
          type="button"
          onClick={() => {
            chrome.storage.local.remove('lastNeedsHuman');
            setTooBigReq(null);
            startAnnotating();
          }}
          style={{
            height: 42,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-line)',
            background: 'var(--color-surface)',
            color: 'var(--color-ink)',
            fontSize: 14,
          }}
        >
          Split into smaller notes
        </button>
        <button
          type="button"
          onClick={() => {
            chrome.storage.local.remove('lastNeedsHuman');
            setTooBigReq(null);
          }}
          style={{
            border: 0,
            background: 'none',
            color: 'var(--color-stone)',
            fontSize: 13,
            padding: 4,
          }}
        >
          Edit my notes
        </button>
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          background: 'var(--color-violet)',
          color: 'var(--color-surface)',
          padding: '26px 22px 24px',
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 'var(--radius-pin)',
            background: 'var(--color-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14,
          }}
        >
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: '50%',
              background: 'var(--color-marker)',
            }}
          />
        </div>
        <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.12, fontWeight: 700 }}>
          Point at it.
          <br />
          Nudge fixes it.
        </h1>
        <p style={{ margin: '10px 0 0', fontSize: 13.5, opacity: 0.9, lineHeight: 1.45 }}>
          Mark a small UI problem on any staging page. An agent opens a PR that follows your
          team&apos;s code.
        </p>
      </div>

      <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: user ? 'var(--color-violet)' : 'var(--color-marker)',
              color: user ? 'var(--color-surface)' : 'var(--color-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              flex: 'none',
            }}
          >
            {user ? '✓' : '1'}
          </span>
          <div>
            <div style={{ fontWeight: 600 }}>
              {user ? `Signed in as ${user.name}` : me === 'loading' ? 'Checking…' : me === 'offline' ? "Can't reach Nudge" : 'Sign in'}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--color-stone)' }}>
              {user ? user.email : me === 'offline' ? 'Is the Nudge API running?' : 'You need an account to leave notes.'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: resolved?.matched ? 'var(--color-violet)' : 'var(--color-marker)',
              color: resolved?.matched ? 'var(--color-surface)' : 'var(--color-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              flex: 'none',
            }}
          >
            {resolved?.matched ? '✓' : '!'}
          </span>
          <div>
            <div style={{ fontWeight: 600 }}>
              {resolved?.repo
                ? `This page belongs to ${resolved.repo.id}`
                : 'No repo matched yet'}
            </div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--color-stone)',
                fontFamily: 'var(--font-code)',
              }}
            >
              {pageHost} → {resolved?.repo?.id ?? 'not connected'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              border: '1.5px solid var(--color-violet)',
              color: 'var(--color-violet)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              flex: 'none',
            }}
          >
            3
          </span>
          <div>
            <div style={{ fontWeight: 600 }}>Try it</div>
            <div style={{ fontSize: 12.5, color: 'var(--color-stone)', lineHeight: 1.5 }}>
              Press <span className="kbd">Alt</span> <span className="kbd">N</span>, click anything
              that looks off, and say what should change.
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-paper)',
            borderRadius: 'var(--radius-md)',
            padding: '11px 13px',
            fontSize: 12.5,
            color: 'var(--color-stone)',
            lineHeight: 1.45,
          }}
        >
          Good for spacing, alignment, colour, text and swapping components. Bigger changes go to a
          person.
        </div>

        <button
          type="button"
          onClick={user ? startAnnotating : signIn}
          disabled={me === 'loading' || me === 'offline'}
          style={{
            height: 44,
            borderRadius: 'var(--radius-md)',
            border: 0,
            background: 'var(--color-violet)',
            color: 'var(--color-surface)',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          {me === null ? 'Continue with Google' : 'Start annotating'}
        </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<PopupApp />);
