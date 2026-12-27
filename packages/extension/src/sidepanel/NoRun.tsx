import { Logo } from '../ui/Logo';

export function NoRun({ problem }: { problem: string }) {
  return (
    <main className="run">
      <header className="bar">
        <Logo />
      </header>
      <div className="pad stack">
        <h1>No run yet</h1>
        {problem && (
          <p role="alert" className="alert">
            {problem}
          </p>
        )}
        <p className="muted">
          Press <span className="kbd">Alt</span> <span className="kbd">N</span> on a staging page, add a note or an
          edit, then review and send it. The run shows up here.
        </p>
      </div>
    </main>
  );
}
