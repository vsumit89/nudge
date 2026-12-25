import { Columns3, List } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type RequestsView = 'board' | 'list';

export function ViewToggle({
  value,
  onChange,
}: {
  value: RequestsView;
  onChange: (view: RequestsView) => void;
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as RequestsView)}>
      <TabsList aria-label="View">
        <TabsTrigger value="board" className="gap-1.5">
          <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
          Board
        </TabsTrigger>
        <TabsTrigger value="list" className="gap-1.5">
          <List className="h-3.5 w-3.5" aria-hidden="true" />
          List
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
