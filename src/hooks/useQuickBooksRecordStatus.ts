import { useQuery } from '@tanstack/react-query';
import { quickbooksService } from '@/services/quickbooksService';
import { QUICKBOOKS_RECORD_STATUS_KEY } from '@/lib/quickbooksQuery';
import type { QuickBooksRecordEntity, QuickBooksRecordStatus } from '@/types/quickbooks';

/** A status this fresh is shown as is; opening the badge asks again regardless. */
const STALE_MS = 30_000;

/**
 * Where one record stands with QuickBooks, or null when there is nothing to show:
 * QuickBooks is not connected, or the lookup failed. The badge is an extra on a
 * record's page, so a failed lookup hides it rather than raising an error.
 */
export function useQuickBooksRecordStatus(entityType: QuickBooksRecordEntity, recordId: string) {
  return useQuery({
    queryKey: [...QUICKBOOKS_RECORD_STATUS_KEY, entityType, recordId],
    queryFn: () => quickbooksService.recordStatus(entityType, [recordId]),
    enabled: Boolean(recordId),
    staleTime: STALE_MS,
    retry: false,
    select: (result): QuickBooksRecordStatus | null => (result.connected ? (result.records[0] ?? null) : null),
  });
}
