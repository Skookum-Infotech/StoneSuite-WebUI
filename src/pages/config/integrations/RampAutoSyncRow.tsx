import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { Switch } from '@/components/ui/switch';
import { RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampStatus } from '@/types/ramp';

interface RampAutoSyncRowProps {
  status: RampStatus;
  canConfigure: boolean;
}

/** The switch that keeps vendor bills in step with Ramp without anyone pressing Sync now. */
export function RampAutoSyncRow({ status, canConfigure }: RampAutoSyncRowProps) {
  const qc = useQueryClient();
  const labelId = useId();
  const descId = useId();

  const setAutoSync = useMutation({
    mutationFn: (enabled: boolean) => rampService.setAutoSync(enabled),
    onSuccess: (next) => {
      qc.setQueryData(RAMP_STATUS_KEY, next);
      toast.success(next.autoSync ? 'Automatic Ramp sync is on.' : 'Automatic Ramp sync is off.');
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
          A few seconds after a vendor bill changes here, StoneSuite syncs with Ramp. It also looks when someone opens
          vendor bills or vendor payments (at most every 2 minutes), and once a day. When this is off, nothing moves until
          someone presses Sync now or syncs a record from its page.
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
