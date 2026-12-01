import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { Switch } from '@/components/ui/switch';
import { relativeTime } from '@/lib/recentRecordRoute';
import { QUICKBOOKS_STATUS_KEY } from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';
import type { QuickBooksStatus } from '@/types/quickbooks';

interface QuickBooksAutoSyncRowProps {
  status: QuickBooksStatus;
  canConfigure: boolean;
}

/** "Last synced 3m ago" plus the switch that turns automatic customer syncing on or off. */
export function QuickBooksAutoSyncRow({ status, canConfigure }: QuickBooksAutoSyncRowProps) {
  const qc = useQueryClient();
  const labelId = useId();
  const descId = useId();

  const setAutoSync = useMutation({
    mutationFn: (enabled: boolean) => quickbooksService.setAutoSync(enabled),
    onSuccess: (next) => {
      qc.setQueryData(QUICKBOOKS_STATUS_KEY, next);
      toast.success(next.autoSync ? 'Automatic QuickBooks sync is on.' : 'Automatic QuickBooks sync is off.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not change automatic sync.')),
  });

  return (
    <div className="mt-5 flex items-start justify-between gap-4 rounded-lg border border-stone-200 px-4 py-3 dark:border-stone-800">
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-semibold text-stone-900 dark:text-white">
          Sync automatically
        </p>
        <p id={descId} className="mt-0.5 text-xs text-stone-500">
          Customers, items, invoices, payments, credit memos and refunds, once a day and a few seconds after one is
          saved or changes status.{' '}
          {status.webhooks
            ? 'QuickBooks tells us the moment something changes there, so those edits arrive within seconds.'
            : 'Edits made in QuickBooks arrive with the daily run, or when you press Sync now.'}
        </p>
        <p className="mt-1 text-xs font-medium text-stone-600 dark:text-stone-300">
          {status.lastSyncedAt ? `Last synced ${relativeTime(status.lastSyncedAt)}` : 'Not synced yet'}
        </p>
      </div>
      <Switch
        checked={status.autoSync}
        onCheckedChange={(enabled) => setAutoSync.mutate(enabled)}
        disabled={!canConfigure || setAutoSync.isPending}
        aria-labelledby={labelId}
        aria-describedby={descId}
        aria-label="Sync automatically"
      />
    </div>
  );
}
