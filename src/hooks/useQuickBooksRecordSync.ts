import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { quickbooksService } from '@/services/quickbooksService';
import {
  QUICKBOOKS_LOG_KEY,
  QUICKBOOKS_RECORD_STATUS_KEY,
  QUICKBOOKS_STATUS_KEY,
  describeRecordSyncOutcome,
} from '@/lib/quickbooksQuery';
import { RECORD_LIST_KEYS } from '@/hooks/useQuickBooksSync';
import type { QuickBooksRecordEntity } from '@/types/quickbooks';

const FAILED_MESSAGE = 'Could not sync this record with QuickBooks.';

/**
 * Syncs one record with QuickBooks, together with whatever it needs that QuickBooks
 * does not have yet (an invoice's customer and items, say). Everything else is left
 * alone, so this is the quick way to retry one record after fixing what held it back.
 * The person is told where the record ended up, and the lists it may have changed and
 * the badges are refreshed.
 */
export function useQuickBooksRecordSync(entityType: QuickBooksRecordEntity, recordId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => quickbooksService.syncRecord(entityType, recordId),
    onSuccess: ({ record }) => {
      const { kind, text } = describeRecordSyncOutcome(record);
      toast[kind](text);
    },
    onError: (error) => toast.error(apiErrorMessage(error, FAILED_MESSAGE)),
    onSettled: () => {
      RECORD_LIST_KEYS[entityType].forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_RECORD_STATUS_KEY });
    },
  });
}
