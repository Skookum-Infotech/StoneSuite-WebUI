import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { describeRampRecordResult, RAMP_LOG_KEY, RAMP_RECORD_KEYS, RAMP_RECORD_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampRecordEntity } from '@/types/ramp';

/** Syncs one vendor or vendor bill with Ramp now, then refreshes the record and its badge. */
export function useRampRecordSync(entityType: RampRecordEntity, recordId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rampService.syncRecord(entityType, recordId),
    onSuccess: (result) => toast.success(describeRampRecordResult(entityType, result)),
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not sync this record with Ramp.')),
    onSettled: () => {
      [...RAMP_RECORD_KEYS, RAMP_LOG_KEY, RAMP_RECORD_STATUS_KEY].forEach(
        (queryKey) => void qc.invalidateQueries({ queryKey }),
      );
    },
  });
}
