import type { RepoRecord } from '@nudge/shared';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ALL = 'all';

/** Narrows the requests to one repo. An empty value means every repo. */
export function RepoFilter({ repos, value, onChange }: { repos: RepoRecord[]; value: string; onChange: (repoId: string) => void }) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? '' : v)}>
      <SelectTrigger aria-label="Show requests from" className="h-8 w-auto max-w-[240px] gap-2 px-2.5 py-0 font-mono text-[13px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL} className="font-mono text-[13px]">
          All repos
        </SelectItem>
        {repos.map((r) => (
          <SelectItem key={r.id} value={r.id} className="font-mono text-[13px]">
            {r.id}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
