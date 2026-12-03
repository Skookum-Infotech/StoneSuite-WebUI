import { useQuery } from '@tanstack/react-query';
import { HUBSPOT_RECORD_STATUS_KEY } from '@/lib/hubspotQuery';
import { hubspotService } from '@/services/hubspotService';
import type { HubSpotRecordEntity, HubSpotRecordStatus } from '@/types/hubspot';

/** A status this fresh is shown as is; opening the badge asks again regardless. */
const STALE_MS = 30_000;

/**
 * Where one record stands with HubSpot, or null when there is nothing to show: HubSpot
 * is not connected. The badge is an extra on a record's page, so a failed lookup hides
 * it rather than raising an error.
 */
export function useHubSpotRecordStatus(entityType: HubSpotRecordEntity, recordId: string) {
  return useQuery({
    queryKey: [...HUBSPOT_RECORD_STATUS_KEY, entityType, recordId],
    queryFn: () => hubspotService.recordStatus(entityType, [recordId]),
    enabled: Boolean(recordId),
    staleTime: STALE_MS,
    retry: false,
    select: (result): { record: HubSpotRecordStatus; hubId?: number } | null => {
      const record = result.connected ? result.records[0] : undefined;
      return record ? { record, hubId: result.hubId } : null;
    },
  });
}
