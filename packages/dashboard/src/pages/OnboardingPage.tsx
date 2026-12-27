import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { ConnectRepoStep } from '../components/ConnectRepoStep';
import { CreateOrgStep } from '../components/CreateOrgStep';
import { InviteStep } from '../components/InviteStep';
import { Logo } from '../components/Logo';
import { PendingInvites } from '../components/PendingInvites';
import { useSession } from '../session';

const STEPS = ['org', 'repo', 'invite'] as const;

/** Join an org you were invited to, or create one and set it up. Also used to add another org later. */
export function OnboardingPage() {
  const { me, isAdmin } = useSession();
  const navigate = useNavigate();
  // In the URL, so coming back from GitHub lands on the right step.
  const [params, setParams] = useSearchParams();
  const wanted = STEPS.find((s) => s === params.get('step')) ?? 'org';
  const step = isAdmin ? wanted : 'org'; // the later steps need an org to set up
  const number = STEPS.indexOf(step) + 1;
  const goTo = (next: (typeof STEPS)[number]) => setParams({ step: next });

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-[60px] items-center justify-between gap-4 border-b border-line-soft px-8 max-md:px-5">
        <Logo />
        <span className="truncate font-mono text-[13px] text-muted-foreground">{me.user.email}</span>
      </header>
      <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center gap-6 px-4 pb-24 pt-10">
        {step === 'org' && me.invites.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>You&apos;ve been invited</CardTitle>
            </CardHeader>
            <CardContent>
              <PendingInvites />
            </CardContent>
          </Card>
        )}
        <Card key={step} className="animate-card-in">
          <CardHeader>
            <span>
              step {number} of {STEPS.length}
            </span>
            <span className="flex gap-1" aria-hidden="true">
              {STEPS.map((s, i) => (
                <span key={s} className={cn('h-3 w-[22px] border', i < number ? 'border-primary bg-primary' : 'border-input')} />
              ))}
            </span>
          </CardHeader>
          <CardContent className="p-6">
            {step === 'org' ? (
              <CreateOrgStep onCreated={() => goTo('repo')} onCancel={me.org ? () => navigate('/') : undefined} />
            ) : step === 'repo' ? (
              <ConnectRepoStep onDone={() => goTo('invite')} />
            ) : (
              <InviteStep onDone={() => navigate('/')} />
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
