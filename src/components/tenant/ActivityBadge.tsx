import { cn } from '@/lib/utils';
import { activityOf, type AuditActivity } from '@/lib/auditLog';

const ACTIVITY_STYLE: Record<AuditActivity, { label: string; className: string }> = {
  created: { label: 'Created', className: 'bg-accent-lime text-accent-foreground' },
  updated: { label: 'Updated', className: 'bg-workflow-prospect-bg text-workflow-prospect-text' },
  deleted: { label: 'Deleted', className: 'bg-destructive/10 text-destructive' },
};

/** Created / Updated / Deleted pill for a stored audit action. */
export function ActivityBadge({ action }: { action: string }) {
  const activity = ACTIVITY_STYLE[activityOf(action)];
  return (
    <span className={cn('inline-block rounded-md px-2.5 text-2xs font-semibold leading-5', activity.className)}>
      {activity.label}
    </span>
  );
}
