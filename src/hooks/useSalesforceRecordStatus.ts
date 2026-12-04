import { useQuery } from '@tanstack/react-query';
import { SALESFORCE_RECORD_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import type { SalesforceRecordEntity, SalesforceRecordStatus } from '@/types/salesforce';

/** A status this fresh is shown as is; opening the badge asks again regardless. */
const STALE_MS = 30_000;

/**
 * Where one record stands with Salesforce, or null when there is nothing to show: Salesforce
 * is not connected. The badge is an extra on a record's page, so a failed lookup hides
 * it rather than raising an error.
 */
export function useSalesforceRecordStatus(entityType: SalesforceRecordEntity, recordId: string) {
  return useQuery({
    queryKey: [...SALESFORCE_RECORD_STATUS_KEY, entityType, recordId],
    queryFn: () => salesforceService.recordStatus(entityType, [recordId]),
    enabled: Boolean(recordId),
    staleTime: STALE_MS,
    retry: false,
    select: (result): { record: SalesforceRecordStatus; instanceUrl?: string } | null => {
      const record = result.connected ? result.records[0] : undefined;
      return record ? { record, instanceUrl: result.instanceUrl } : null;
    },
  });
}
