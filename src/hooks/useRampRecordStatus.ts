import { useQuery } from '@tanstack/react-query';
import { RAMP_RECORD_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampRecordEntity, RampRecordStatus } from '@/types/ramp';

/** A status this fresh is shown as is; opening the badge asks again regardless. */
const STALE_MS = 30_000;

/**
 * Where one record stands with Ramp, or null when there is nothing to show: Ramp is
 * not connected. The badge is an extra on a record's page, so a failed lookup hides
 * it rather than raising an error.
 */
export function useRampRecordStatus(entityType: RampRecordEntity, recordId: string) {
  return useQuery({
    queryKey: [...RAMP_RECORD_STATUS_KEY, entityType, recordId],
    queryFn: () => rampService.recordStatus(entityType, [recordId]),
    enabled: Boolean(recordId),
    staleTime: STALE_MS,
    retry: false,
    select: (result): RampRecordStatus | null => (result.connected ? (result.records[0] ?? null) : null),
  });
}
