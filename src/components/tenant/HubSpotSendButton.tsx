import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { HUBSPOT_LOG_KEY, HUBSPOT_STATUS_KEY, hubspotRecordUrl } from '@/lib/hubspotQuery';
import { INTEGRATION_RESOURCE } from '@/pages/config/integrations/integrationsCatalog';
import { hubspotService } from '@/services/hubspotService';

/**
 * A small header chip on a lead, prospect or customer page that sends the record to
 * HubSpot now. It shows only while HubSpot is connected and to people who may
 * configure integrations, so tenants without HubSpot never see it.
 */
export function HubSpotSendButton({ recordId }: { recordId: string }) {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const { data: status } = useQuery({
    queryKey: HUBSPOT_STATUS_KEY,
    queryFn: hubspotService.getStatus,
    enabled: canConfigure,
  });
  const send = useMutation({
    mutationFn: () => hubspotService.syncRecord(recordId),
    onSuccess: (result) => {
      const url = hubspotRecordUrl(status?.hubId, 'contact', result.contactId);
      const what = result.action === 'created' ? 'Contact created' : 'Contact updated';
      toast.success(`Sent to HubSpot as a ${result.stage.toLowerCase()}. ${what}.`, {
        action: url ? { label: 'Open', onClick: () => window.open(url, '_blank', 'noopener') } : undefined,
      });
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not send this record to HubSpot.')),
    onSettled: () => void qc.invalidateQueries({ queryKey: HUBSPOT_LOG_KEY }),
  });

  if (!canConfigure || !status?.connected) return null;
  return (
    <button
      type="button"
      onClick={() => send.mutate()}
      disabled={send.isPending}
      aria-label="Send this record to HubSpot"
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-2xs font-semibold text-orange-700 transition-colors hover:bg-orange-100 disabled:opacity-60"
    >
      {send.isPending ? (
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
      ) : (
        <Send className="size-3" aria-hidden="true" />
      )}
      {send.isPending ? 'Sending…' : 'Send to HubSpot'}
    </button>
  );
}
