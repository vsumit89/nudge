import { Button } from '@/components/ui/button';
import { ConnectRepoForm } from './ConnectRepoForm';

export function ConnectRepoStep({ onDone }: { onDone: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-4xl font-black leading-none">Connect a repository</h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">The code behind the pages you want to improve.</p>
      </div>
      <ConnectRepoForm
        returnTo="/onboarding?step=repo"
        onConnected={onDone}
        secondary={
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            Skip for now
          </Button>
        }
      />
    </div>
  );
}
