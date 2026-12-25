import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { api } from '../api';
import { ReposPage } from '../pages/ReposPage';
import { RequestDetailPage } from '../pages/RequestDetailPage';
import { RequestsPage } from '../pages/RequestsPage';
import { RulesPage } from '../pages/RulesPage';
import { SettingsPage } from '../pages/SettingsPage';
import { TokensPage } from '../pages/TokensPage';
import { useSession } from '../session';
import { ExtensionGuideDialog } from './ExtensionGuideDialog';
import { TopNav } from './TopNav';

/** The signed-in app, for someone who belongs to an org. */
export function Workspace() {
  const { me } = useSession();
  const [repos, setRepos] = useState<RepoRecord[] | null>(null);
  const [error, setError] = useState('');
  const [chosenRepoId, setChosenRepoId] = useState('');
  const [extOpen, setExtOpen] = useState(false);
  const hasOrg = me.org !== null;

  const loadRepos = () =>
    api
      .getRepos()
      .then((res) => {
        setRepos(res.repos);
        setError('');
      })
      .catch((err: Error) => setError(err.message));

  useEffect(() => {
    if (!hasOrg) return;
    void loadRepos();
    // The extension updates repos while you're on the site, so look again when you come back.
    window.addEventListener('focus', loadRepos);
    return () => window.removeEventListener('focus', loadRepos);
  }, [hasOrg]);

  if (!hasOrg) return <Navigate to="/onboarding" replace />;
  // Pages read repos when they mount, so wait for them.
  if (!repos) {
    return (
      <p role="status" className="py-24 text-center text-sm text-muted-foreground">
        {error || 'Loading…'}
      </p>
    );
  }

  const activeRepo = repos.find((r) => r.id === chosenRepoId) ?? repos[0];
  const activeRepoId = activeRepo?.id ?? '';

  return (
    <>
      <TopNav
        repos={repos}
        activeRepoId={activeRepoId}
        onRepoChange={setChosenRepoId}
        onOpenExtensionGuide={() => setExtOpen(true)}
      />
      <Routes>
        <Route path="/" element={<RequestsPage activeRepoId={activeRepoId} />} />
        <Route path="/requests/:id" element={<RequestDetailPage />} />
        <Route path="/repos" element={<ReposPage repos={repos} onRefresh={loadRepos} />} />
        <Route
          path="/repos/:owner/:name/tokens"
          element={<TokensPage repos={repos} onSaved={loadRepos} />}
        />
        <Route path="/rules" element={<RulesPage repo={activeRepo} onSaved={loadRepos} />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ExtensionGuideDialog open={extOpen} onOpenChange={setExtOpen} />
    </>
  );
}
