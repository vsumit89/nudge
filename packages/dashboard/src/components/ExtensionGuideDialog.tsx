import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function ExtensionGuideDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Load the Nudge Chrome extension</DialogTitle>
          <DialogDescription>
            Test the full flow locally against the sample staging billing app.
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-2.5 pl-5 text-sm leading-relaxed list-decimal">
          <li>
            Build the extension: <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">npm run build:extension</code>
          </li>
          <li>
            Open <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">chrome://extensions</code> and enable <b>Developer mode</b>.
          </li>
          <li>
            Click <b>Load unpacked</b> and pick <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">packages/extension/dist</code>.
          </li>
          <li>Stay signed in here: the extension uses the same Nudge session.</li>
          <li>
            Visit the staging playground on <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">http://localhost:5184</code> and press <kbd className="rounded bg-primary-tint px-1.5 py-0.5 font-mono text-xs text-primary-dark">Alt</kbd> + <kbd className="rounded bg-primary-tint px-1.5 py-0.5 font-mono text-xs text-primary-dark">N</kbd>.
          </li>
        </ol>
        <DialogFooter>
          <Button variant="outline" size="sm" asChild>
            <a href="http://localhost:5184" target="_blank" rel="noreferrer">
              Open playground
            </a>
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
