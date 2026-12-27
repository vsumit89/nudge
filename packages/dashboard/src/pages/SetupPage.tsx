import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { api } from '../api';
import { RepoSetupPanel } from '../components/RepoSetupPanel';
import { TabIntro } from '../components/TabIntro';
import { WorkerPanel } from '../components/WorkerPanel';

/** What one repo needs before Nudge can fix its UI. */
export function SetupPage({ repo, onSaved }: { repo: RepoRecord; onSaved: () => Promise<void> }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');

  const saveAddress = async (value: string) => {
    setError('');
    setSaving('staging_url');
    try {
      await api.updateRepoSetup(repo.id, { stepId: 'staging_url', done: true, value });
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving('');
    }
  };

  return (
    <>
      <TabIntro>The agent that does the work, and what Nudge needs before it can fix this repo&apos;s UI.</TabIntro>
      <WorkerPanel key={repo.id} repo={repo} onSaved={onSaved} />
      <RepoSetupPanel
        repo={repo}
        saving={saving}
        error={error}
        onConnect={() => navigate('/repos?connect=1')}
        onAddress={saveAddress}
      />
    </>
  );
}
