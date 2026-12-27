import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { GroupBy } from '@/lib/board';

export function GroupBySelect({ value, onChange }: { value: GroupBy; onChange: (next: GroupBy) => void }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[13px] text-muted-foreground">
      group by
      <Select value={value} onValueChange={(v) => onChange(v as GroupBy)}>
        <SelectTrigger aria-label="Group by" className="h-8 w-[104px] py-0 font-mono text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="status">Status</SelectItem>
          <SelectItem value="person">Person</SelectItem>
          <SelectItem value="page">Page</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
