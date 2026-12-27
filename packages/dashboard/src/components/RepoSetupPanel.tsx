import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { RepoRecord } from '@nudge/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useSession } from '../session';
import { CodeSnippet } from './CodeSnippet';
import { SetupStep } from './SetupStep';
import { SourceStatus } from './SourceStatus';

/** What one repo still needs before Nudge can fix its UI. */
export function RepoSetupPanel({
  repo,
  saving,
  error,
  onConnect,
  onAddress,
}: {
  repo: RepoRecord;
  /** The step being saved, if any. */
  saving: string;
  error: string;
  onConnect: () => void;
  onAddress: (address: string) => void;
}) {
  const { isAdmin } = useSession();
  const [address, setAddress] = useState(repo.urlPatterns[0] ?? '');
  const total = repo.setupSteps.length;
  const done = repo.setupSteps.filter((s) => s.done).length;
  const next = repo.setupSteps.findIndex((s) => !s.done);
  const left = total - done;

  return (
    <Card role="region" aria-label={`Setup for ${repo.id}`} className="flex max-w-[860px] flex-col">
      <CardHeader>
        <h2 className="font-normal">
          {done} of {total} done
        </h2>
        <span className={left ? 'flex-none text-marker' : 'flex-none text-success'}>
          {left ? `${left} ${left === 1 ? 'step' : 'steps'} left` : 'ready'}
        </span>
      </CardHeader>
      {error && (
        <p role="alert" className="border-b border-destructive-line bg-destructive-tint px-[18px] py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}
      <fieldset disabled={!isAdmin}>
        <ol>
          {repo.setupSteps.map((step, i) => {
            const state = `${step.title}: ${step.done ? 'done' : 'not done'}`;
            // Nothing here is ticked by hand: each step is done once Nudge sees that it is.
            const onClick = step.id === 'github_app' && repo.codeHost === null ? onConnect : undefined;
            return (
              <SetupStep
                key={step.id}
                busy={saving === step.id}
                step={step}
                number={i + 1}
                next={i === next}
                label={step.id === 'github_app' ? 'Connect GitHub' : state}
                onClick={onClick}
              >
                {step.id === 'source_plugin' ? (
                  <>
                    {step.codeSnippet && <CodeSnippet code={step.codeSnippet} />}
                    <SourceStatus labels={repo.sourceLabels} />
                    <span className="break-words text-[13px] text-muted-foreground">
                      {repo.sourceLabels
                        ? `Last checked on ${repo.sourceLabels.page}`
                        : 'Open your site and press Alt+N. Nudge checks it for you.'}
                    </span>
                  </>
                ) : step.id === 'agents_md' ? (
                  <Link to={`/repos/${repo.id}/rules`} className="text-link self-start text-[13px]">
                    {step.done ? 'Edit it in Rules' : 'Write it in Rules'}
                  </Link>
                ) : step.id === 'staging_url' ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onAddress(address.trim());
                    }}
                  >
                    <Input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="staging.acme.app"
                      aria-label="Address"
                      className="h-9 font-mono text-[13px]"
                      required
                    />
                    <Button type="submit" variant="outline" size="sm" busy={saving === step.id}>
                      Save address
                    </Button>
                  </form>
                ) : step.codeSnippet ? (
                  <CodeSnippet code={step.codeSnippet} />
                ) : null}
              </SetupStep>
            );
          })}
        </ol>
      </fieldset>
    </Card>
  );
}
