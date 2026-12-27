import { useEffect, useRef } from 'react';
import { API_BASE } from '../api';

type Handlers = Record<string, (data: never) => void>;

/**
 * Listens to a stream from the API while the page is open and in view. The API sends everything on
 * connecting, so coming back to a tab always starts from the current state.
 */
export function useLive(path: string | null, handlers: Handlers, onRefused: () => void) {
  const latest = useRef({ handlers, onRefused });
  latest.current = { handlers, onRefused };
  const names = Object.keys(handlers).join(' ');

  useEffect(() => {
    if (path === null) return;
    let source: EventSource | undefined;

    const open = () => {
      const next = new EventSource(`${API_BASE}${path}`);
      for (const name of names.split(' ')) {
        next.addEventListener(name, (e) => latest.current.handlers[name](JSON.parse((e as MessageEvent).data) as never));
      }
      // The browser reconnects by itself, unless the API said no: signed out, or it isn't there.
      next.onerror = () => next.readyState === EventSource.CLOSED && latest.current.onRefused();
      source = next;
    };
    // Browsers allow only a few open connections per site, so tabs in the background let go of theirs.
    const follow = () => {
      source?.close();
      source = undefined;
      if (!document.hidden) open();
    };

    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      source?.close();
    };
  }, [path, names]);
}
