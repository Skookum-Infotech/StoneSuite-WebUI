import { cn } from '@/lib/utils';
import { activityOf, type AuditActivity } from '@/lib/auditLog';

const ACTIVITY_STYLE: Record<AuditActivity, { label: string; className: string }> = {
  created: { label: 'Created', className: 'bg-accent-lime text-accent-foreground' },
  updated: { label: 'Updated', className: 'bg-workflow-prospect-bg text-workflow-prospect-text' },
  deleted: { label: 'Deleted', className: 'bg-destructive/10 text-destructive' },
};

// An emailed document changed nothing, so it does not read as "Updated".
const SENT_STYLE = { label: 'Sent', className: 'bg-stone-100 text-stone-700' };

/** Created / Updated / Deleted / Sent pill for a stored audit action. */
export function ActivityBadge({ action }: { action: string }) {
  const activity = action === 'document.sent' ? SENT_STYLE : ACTIVITY_STYLE[activityOf(action)];
  return (
    <span className={cn('inline-block rounded-md px-2.5 text-2xs font-semibold leading-5', activity.className)}>
      {activity.label}
    </span>
  );
}
