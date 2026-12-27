import type { CheckResult } from '@nudge/shared';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const TONE: Record<CheckResult['status'], string> = {
  passed: 'text-success',
  failed: 'text-destructive',
  running: 'text-marker',
  skipped: 'text-muted-foreground',
};

export function ChecksPanel({ checks }: { checks: CheckResult[] }) {
  const failed = checks.filter((c) => c.status === 'failed').length;
  const passed = checks.filter((c) => c.status === 'passed').length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Checks</CardTitle>
        {checks.length > 0 && (
          <span className={failed ? 'text-destructive' : 'text-success'}>
            {failed ? `${failed} failed` : `${passed} passed`}
          </span>
        )}
      </CardHeader>
      {checks.length === 0 ? (
        <p className="px-[18px] py-4 text-sm text-muted-foreground">Checks run after the agent edits files.</p>
      ) : (
        <ul>
          {checks.map((check) => (
            <li
              key={check.id}
              className="flex justify-between gap-4 border-b border-line-row px-[18px] py-2.5 font-mono text-[13px] last:border-b-0"
            >
              <span className="flex-none lowercase">{check.label}</span>
              <span className={cn('text-right', TONE[check.status])}>{check.detail || check.status}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
