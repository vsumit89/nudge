import { useState } from 'react';
import type { RequestRecord } from '@nudge/shared';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { groupRequests, type GroupBy } from '@/lib/board';
import { RequestGroupSection } from './RequestGroupSection';

const GROUP_KEY = 'nudge.requests.groupBy';

function savedGroupBy(): GroupBy {
  const saved = localStorage.getItem(GROUP_KEY);
  return saved === 'person' || saved === 'page' ? saved : 'status';
}

export function RequestsList({ requests }: { requests: RequestRecord[] }) {
  const [groupBy, setGroupBy] = useState<GroupBy>(savedGroupBy);

  const change = (next: string) => {
    setGroupBy(next as GroupBy);
    localStorage.setItem(GROUP_KEY, next);
  };

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-end gap-2 text-[13px] text-muted-foreground">
        Group by
        <Select value={groupBy} onValueChange={change}>
          <SelectTrigger aria-label="Group by" className="h-8 w-[112px] rounded-md text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="status">Status</SelectItem>
            <SelectItem value="person">Person</SelectItem>
            <SelectItem value="page">Page</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Card className="overflow-hidden">
        {requests.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No requests match this filter yet.</p>
        ) : (
          groupRequests(requests, groupBy).map((group) => (
            <RequestGroupSection key={`${groupBy}-${group.id}`} group={group} />
          ))
        )}
      </Card>
    </div>
  );
}
