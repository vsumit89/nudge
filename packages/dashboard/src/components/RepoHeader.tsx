import { Link } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { RepoTab } from './RepoTab';

/** Which repo you're in, and the parts of it you can open. */
export function RepoHeader({ repo, unsavedRules }: { repo: RepoRecord; unsavedRules: number }) {
  const [owner, name] = repo.id.split('/');
  const left = repo.setupSteps.filter((s) => !s.done).length;
  return (
    <header className="flex flex-col gap-3.5">
      <p className="flex items-center gap-2.5 font-mono text-[13px] text-muted-foreground">
        <Link to="/repos" className="text-link">
          Repos
        </Link>
        <span>/</span>
      </p>
      <h1 className="break-words font-display text-[48px] font-black leading-none max-md:text-[32px]">
        {owner}/<wbr />
        {name}
      </h1>
      <nav aria-label={`Parts of ${repo.id}`} className="mt-2.5 flex gap-7 border-b border-border max-md:gap-5">
        <RepoTab to={`/repos/${repo.id}/requests`}>Requests</RepoTab>
        <RepoTab to={`/repos/${repo.id}/rules`} note={unsavedRules ? `${unsavedRules} not saved` : ''} alert>
          Rules
        </RepoTab>
        <RepoTab to={`/repos/${repo.id}/tokens`} note={String(repo.tokens.length)}>
          Tokens
        </RepoTab>
        <RepoTab to={`/repos/${repo.id}/setup`} note={left ? `${left} left` : ''} alert>
          Setup
        </RepoTab>
      </nav>
    </header>
  );
}
