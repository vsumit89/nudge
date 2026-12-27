import { useEffect, useRef, useState } from 'react';
import { runSeconds, type RunRecord } from '@nudge/shared';

/** The run's time, ticking every second while the agent works. It never jumps back while the page is open. */
export function useRunSeconds(run: RunRecord | undefined): number {
  const [, setSeconds] = useState(0);
  const most = useRef({ id: '', seconds: 0 });

  useEffect(() => {
    if (!run?.elapsedAt) return;
    // More often than every second, so none is skipped. It only redraws when the number changes.
    const timer = window.setInterval(() => setSeconds(runSeconds(run)), 250);
    return () => window.clearInterval(timer);
  }, [run]);

  if (!run) return 0;
  const seconds = runSeconds(run);
  if (!run.elapsedAt) return seconds;
  most.current = { id: run.id, seconds: most.current.id === run.id ? Math.max(most.current.seconds, seconds) : seconds };
  return most.current.seconds;
}
