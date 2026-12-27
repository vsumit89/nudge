import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Lines to add to someone's project, with a button to copy them. */
export function CodeSnippet({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="flex items-start border border-border bg-success-tint">
      <pre className="flex-1 overflow-x-auto p-3 font-mono text-xs leading-relaxed text-success">{code}</pre>
      <Button type="button" variant="outline" size="xs" onClick={copy} className="m-2">
        {copied && <Check className="h-3 w-3 animate-card-in text-success" aria-hidden="true" />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </Button>
    </div>
  );
}
