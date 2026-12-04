import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { describeSalesforceRecordResult, SALESFORCE_LOG_KEY, SALESFORCE_RECORD_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';

/** Query key roots of a CRM record's page and the lists it is in (see the detail pages). */
const CRM_KEYS = [['crm-record'], ['crm-records']];

/**
 * Syncs one lead, prospect or customer with Salesforce now: newer edits made there are
 * taken first, then the record is sent. The badges are refreshed, and so is the record.
 */
export function useSalesforceRecordSync(recordId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => salesforceService.syncRecord(recordId),
    onSuccess: (result) => toast.success(describeSalesforceRecordResult(result)),
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not send this record to Salesforce.')),
    onSettled: () => {
      CRM_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
      void qc.invalidateQueries({ queryKey: SALESFORCE_LOG_KEY });
      void qc.invalidateQueries({ queryKey: SALESFORCE_RECORD_STATUS_KEY });
    },
  });
}
