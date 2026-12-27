import { Skeleton } from './Skeleton';

/** A request page's shape while it loads. */
export function RequestDetailSkeleton() {
  const panel = (rows: number) => (
    <div className="panel">
      <div className="flex min-h-[43px] items-center border-b border-line-soft px-[18px]">
        <Skeleton className="w-24" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5 border-b border-line-row px-[18px] py-4 last:border-b-0">
          <Skeleton className="w-3/4" />
          <Skeleton className="w-2/5" />
        </div>
      ))}
    </div>
  );
  return (
    <div role="status" className="flex animate-appear flex-col gap-8">
      <span className="sr-only">Loading request…</span>
      <div className="flex flex-col gap-4">
        <Skeleton className="w-40" />
        <Skeleton className="h-11 w-[560px] max-w-full" />
        <Skeleton className="w-72 max-w-full" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          {panel(2)}
          {panel(3)}
        </div>
        {panel(6)}
      </div>
    </div>
  );
}
