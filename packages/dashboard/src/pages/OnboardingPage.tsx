import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card } from '@/components/ui/card';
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
  const goTo = (next: (typeof STEPS)[number]) => setParams({ step: next });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center gap-5 px-4 py-10">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="truncate text-xs text-muted-foreground">{me.user.email}</span>
      </div>
      {step === 'org' && me.invites.length > 0 && (
        <Card className="p-6">
          <h2 className="font-display text-lg font-bold">You&apos;ve been invited</h2>
          <PendingInvites className="mt-3" />
        </Card>
      )}
      <Card key={step} className="animate-card-in p-6">
        <p className="mb-1 text-xs text-muted-foreground">Step {STEPS.indexOf(step) + 1} of {STEPS.length}</p>
        {step === 'org' ? (
          <CreateOrgStep onCreated={() => goTo('repo')} onCancel={me.org ? () => navigate('/') : undefined} />
        ) : step === 'repo' ? (
          <ConnectRepoStep onDone={() => goTo('invite')} />
        ) : (
          <InviteStep onDone={() => navigate('/')} />
        )}
      </Card>
    </main>
  );
}
