import { cn } from '@/lib/utils';

export function BeforeAfterPreview({ compact = false }: { compact?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <div
        className={cn(
          'flex flex-col justify-between rounded-lg border border-preview-border bg-preview-bg text-preview-text',
          compact ? 'min-h-[118px] p-3.5' : 'min-h-[156px] p-5'
        )}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline gap-2">
            <span className={cn('font-semibold', compact ? 'text-[22px]' : 'text-[28px]')}>
              Team
            </span>
            <span className="relative top-1 text-xs text-preview-muted">$12 / seat / month</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-preview-text px-2 py-1 text-[11px] font-semibold text-preview-bg">
              Upgrade plan
            </span>
            <span className="rounded-md border border-preview-line px-3.5 py-2 text-xs text-preview-text">
              Manage seats
            </span>
          </div>
        </div>
        <span className="mt-3.5 text-xs text-preview-muted">Before</span>
      </div>

      <div
        className={cn(
          'flex flex-col justify-between rounded-lg border-2 border-primary bg-preview-bg text-preview-text ring-[3px] ring-primary-tint',
          compact ? 'min-h-[118px] p-3.5' : 'min-h-[156px] p-5'
        )}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline gap-2">
            <span className={cn('font-semibold', compact ? 'text-[22px]' : 'text-[28px]')}>
              Team
            </span>
            <span className="text-xs text-preview-muted">$12 / seat / month</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-preview-text px-3.5 py-2 text-xs font-semibold text-preview-bg">
              Upgrade plan
            </span>
            <span className="rounded-md border border-preview-line px-3.5 py-2 text-xs text-preview-text">
              Manage seats
            </span>
          </div>
        </div>
        <span className="mt-3.5 text-xs font-medium text-violet-border-soft">After</span>
      </div>
    </div>
  );
}
