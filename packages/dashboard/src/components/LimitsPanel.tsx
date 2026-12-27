import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import type { LimitKey, Limits } from '@/lib/rules';
import { LimitField } from './LimitField';

const LIMITS: { key: LimitKey; label: string; choices: number[]; usual: number }[] = [
  { key: 'maxFiles', label: 'Files changed', choices: [3, 5, 10], usual: 5 },
  { key: 'maxLines', label: 'Lines changed', choices: [40, 80, 200], usual: 80 },
  { key: 'maxTries', label: 'Tries per run', choices: [1, 2, 3], usual: 3 },
  { key: 'maxMinutes', label: 'Time limit, minutes', choices: [5, 10, 20], usual: 10 },
];

/** How much one run may do. Any limit can be taken off, or all of them at once. */
export function LimitsPanel({ limits, saved, onChange }: { limits: Limits; saved: Limits; onChange: (next: Limits) => void }) {
  const none = LIMITS.every(({ key }) => limits[key] === null);
  const setAll = (off: boolean) =>
    onChange(Object.fromEntries(LIMITS.map(({ key, usual }) => [key, off ? null : (saved[key] ?? usual)])) as Limits);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Limits per run</CardTitle>
      </CardHeader>
      <label className="flex cursor-pointer items-start gap-3 border-b border-line-soft px-[18px] py-3.5 transition-colors hover:bg-secondary">
        <Checkbox checked={none} onCheckedChange={(on) => setAll(on === true)} className="mt-0.5" />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm">No limits</span>
          <span className="text-[13px] text-muted-foreground">Let the agent do whatever the change needs.</span>
        </span>
      </label>
      {!none && (
        <div className="grid gap-px bg-line-row">
          {LIMITS.map(({ key, label, choices }) => (
            <LimitField key={key} label={label} choices={choices} value={limits[key]} onChange={(value) => onChange({ ...limits, [key]: value })} />
          ))}
        </div>
      )}
      <p className="border-t border-line-row px-[18px] py-3 text-[13px] leading-relaxed text-muted-foreground">
        {none
          ? 'Paths and checks still apply. Without a time limit, a stuck run keeps costing until someone stops it.'
          : 'Over a limit, the run stops.'}
      </p>
    </Card>
  );
}
