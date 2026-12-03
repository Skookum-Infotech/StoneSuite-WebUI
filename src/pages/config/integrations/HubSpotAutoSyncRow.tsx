import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { Switch } from '@/components/ui/switch';
import { HUBSPOT_STATUS_KEY } from '@/lib/hubspotQuery';
import { hubspotService } from '@/services/hubspotService';
import type { HubSpotStatus } from '@/types/hubspot';

interface HubSpotAutoSyncRowProps {
  status: HubSpotStatus;
  canConfigure: boolean;
}

/** The switch that keeps leads, prospects and customers in step with HubSpot without anyone pressing Sync now. */
export function HubSpotAutoSyncRow({ status, canConfigure }: HubSpotAutoSyncRowProps) {
  const qc = useQueryClient();
  const labelId = useId();
  const descId = useId();

  const setAutoSync = useMutation({
    mutationFn: (enabled: boolean) => hubspotService.setAutoSync(enabled),
    onSuccess: (next) => {
      qc.setQueryData(HUBSPOT_STATUS_KEY, next);
      toast.success(next.autoSync ? 'Automatic HubSpot sync is on.' : 'Automatic HubSpot sync is off.');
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
          A few seconds after a lead, prospect or customer is created, edited, converted or changes status, it is sent
          to HubSpot. Contact details edited in HubSpot come back here. Sync now catches up anything that was missed.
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
