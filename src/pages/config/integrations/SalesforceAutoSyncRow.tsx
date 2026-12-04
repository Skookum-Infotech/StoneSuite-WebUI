import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { Switch } from '@/components/ui/switch';
import { SALESFORCE_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import type { SalesforceStatus } from '@/types/salesforce';

interface SalesforceAutoSyncRowProps {
  status: SalesforceStatus;
  canConfigure: boolean;
}

/** The switch that keeps leads, prospects and customers in step with Salesforce without anyone pressing Sync now. */
export function SalesforceAutoSyncRow({ status, canConfigure }: SalesforceAutoSyncRowProps) {
  const qc = useQueryClient();
  const labelId = useId();
  const descId = useId();

  const setAutoSync = useMutation({
    mutationFn: (enabled: boolean) => salesforceService.setAutoSync(enabled),
    onSuccess: (next) => {
      qc.setQueryData(SALESFORCE_STATUS_KEY, next);
      toast.success(next.autoSync ? 'Automatic Salesforce sync is on.' : 'Automatic Salesforce sync is off.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not change automatic sync.')),
  });

  return (
    <div className="mt-4 flex items-start justify-between gap-4 rounded-lg border border-stone-200 px-4 py-3 dark:border-stone-800">
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-semibold text-stone-900 dark:text-white">
          Sync automatically
        </p>
        <p id={descId} className="mt-0.5 text-xs text-stone-500">
          A few seconds after a lead, prospect or customer changes here, it is sent to Salesforce. Edits made there come
          in then, and when someone opens leads, prospects or customers here (at most every 2 minutes). When this is off, nothing moves until someone presses Sync now
          or sends a record from its page.
        </p>
      </div>
      <Switch
        checked={status.autoSync ?? false}
        onCheckedChange={(enabled) => setAutoSync.mutate(enabled)}
        disabled={!canConfigure || setAutoSync.isPending}
        aria-labelledby={labelId}
        aria-describedby={descId}
        aria-label="Sync automatically"
      />
    </div>
  );
}
