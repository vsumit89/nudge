import { useEffect, useState } from 'react';
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import type { RulesDraft } from '@/lib/rules';
import { api } from '../api';
import { RepoPage } from '../pages/RepoPage';
import { ReposPage } from '../pages/ReposPage';
import { RequestDetailPage } from '../pages/RequestDetailPage';
import { RequestsPage } from '../pages/RequestsPage';
import { SettingsPage } from '../pages/SettingsPage';
import { useSession } from '../session';
import { ExtensionGuideDialog } from './ExtensionGuideDialog';
import { Loading } from './Loading';
import { TopNav } from './TopNav';

/** The signed-in app, for someone who belongs to an org. */
export function Workspace() {
  const { me } = useSession();
  const [repos, setRepos] = useState<RepoRecord[] | null>(null);
  const [error, setError] = useState('');
  const [extOpen, setExtOpen] = useState(false);
  // Unsaved rules by repo, kept here so looking at something else doesn't lose them.
  const [drafts, setDrafts] = useState<Record<string, RulesDraft | null>>({});
  const unsaved = Object.values(drafts).some(Boolean);
  const hasOrg = me.org !== null;
  const inRepo = matchPath('/repos/:owner/:name/*', useLocation().pathname);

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

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  if (!hasOrg) return <Navigate to="/onboarding" replace />;
  // Pages read repos when they mount, so wait for them.
  if (!repos) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <Loading label="opening your workspace" />}
      </main>
    );
  }

  const openRepo = inRepo ? repos.find((r) => r.id === `${inRepo.params.owner}/${inRepo.params.name}`) : undefined;

  return (
    <>
      <TopNav onOpenExtensionGuide={() => setExtOpen(true)} />
      <Routes>
        <Route path="/" element={<RequestsPage repos={repos} />} />
        <Route path="/requests/:id" element={<RequestDetailPage />} />
        <Route path="/repos" element={<ReposPage repos={repos} onRefresh={loadRepos} />} />
        <Route
          path="/repos/:owner/:name/*"
          element={
            <RepoPage
              key={openRepo?.id}
              repo={openRepo}
              draft={openRepo ? (drafts[openRepo.id] ?? null) : null}
              onDraft={(next) => openRepo && setDrafts((all) => ({ ...all, [openRepo.id]: next }))}
              onSaved={loadRepos}
            />
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ExtensionGuideDialog open={extOpen} onOpenChange={setExtOpen} />
    </>
  );
}
