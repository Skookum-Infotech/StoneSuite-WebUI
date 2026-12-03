import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { HUBSPOT_LOG_KEY, HUBSPOT_RECORD_STATUS_KEY } from '@/lib/hubspotQuery';
import { hubspotService } from '@/services/hubspotService';

/** Query key roots of a CRM record's page and the lists it is in (see the detail pages). */
const CRM_KEYS = [['crm-record'], ['crm-records']];

/**
 * Syncs one lead, prospect or customer with HubSpot now: newer edits made there are
 * taken first, then the record is sent. The badges are refreshed, and so is the record.
 */
export function useHubSpotRecordSync(recordId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => hubspotService.syncRecord(recordId),
    onSuccess: (result) => {
      const what = result.action === 'created' ? 'Contact created' : 'Contact updated';
      const received = result.received ? ' Newer details from HubSpot were added here first.' : '';
      toast.success(`Sent to HubSpot as a ${result.stage.toLowerCase()}. ${what}.${received}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not send this record to HubSpot.')),
    onSettled: () => {
      CRM_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
      void qc.invalidateQueries({ queryKey: HUBSPOT_LOG_KEY });
      void qc.invalidateQueries({ queryKey: HUBSPOT_RECORD_STATUS_KEY });
    },
  });
}
