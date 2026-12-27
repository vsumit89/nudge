import { Link, Navigate, Route, Routes } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { fromThisBrowser } from '@/lib/local-rules';
import { changedCount, pageRules, type RulesDraft } from '@/lib/rules';
import { Page } from '../components/Page';
import { RepoHeader } from '../components/RepoHeader';
import { useSession } from '../session';
import { RepoRequestsPage } from './RepoRequestsPage';
import { RulesPage } from './RulesPage';
import { SetupPage } from './SetupPage';
import { TokensPage } from './TokensPage';

/** Everything that belongs to one repo. */
export function RepoPage({
  repo,
  draft,
  onDraft,
  onSaved,
}: {
  repo: RepoRecord | undefined;
  draft: RulesDraft | null;
  onDraft: (next: RulesDraft | null) => void;
  onSaved: () => Promise<void>;
}) {
  const { isAdmin } = useSession();

  if (!repo) {
    return (
      <Page className="text-center text-muted-foreground">
        <p>
          That repo isn&apos;t connected.{' '}
          <Link to="/repos" className="text-link">
            All repos
          </Link>
        </p>
      </Page>
    );
  }

  const kept = !draft && isAdmin ? fromThisBrowser(repo) : null;
  const current = draft ?? (kept && { rules: kept, agentsMdBefore: repo.agentsMd });

  return (
    <Page>
      <RepoHeader repo={repo} unsavedRules={current ? changedCount(current.rules, pageRules(repo)) : 0} />
      <Routes>
        <Route path="requests" element={<RepoRequestsPage repo={repo} />} />
        <Route path="rules" element={<RulesPage repo={repo} draft={current} onDraft={onDraft} onSaved={onSaved} />} />
        <Route path="tokens" element={<TokensPage repo={repo} onSaved={onSaved} />} />
        <Route path="setup" element={<SetupPage repo={repo} onSaved={onSaved} />} />
        <Route path="*" element={<Navigate to={`/repos/${repo.id}/requests`} replace />} />
      </Routes>
    </Page>
  );
}
