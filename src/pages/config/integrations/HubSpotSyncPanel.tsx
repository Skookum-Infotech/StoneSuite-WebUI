import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote } from '@/components/tenant/ui';
import {
  describeSyncResult,
  HUBSPOT_LOG_KEY,
  HUBSPOT_LOG_LIMIT,
  HUBSPOT_RECORD_STATUS_KEY,
  HUBSPOT_SYNC_KEY,
  needsSchemaReconnect,
} from '@/lib/hubspotQuery';
import { hubspotService } from '@/services/hubspotService';
import type { HubSpotStatus } from '@/types/hubspot';
import { HubSpotAutoSyncRow } from './HubSpotAutoSyncRow';

interface HubSpotSyncPanelProps {
  status: HubSpotStatus;
  canConfigure: boolean;
}

/**
 * Keeps leads, prospects and customers in step with HubSpot: contact edits made there
 * are received first, then changed records are sent. Each person is one HubSpot contact
 * (plus their company) whose lifecycle stage follows them from Lead to Prospect to
 * Customer. Only records that changed since their last push are sent.
 *
 * A run keeps going when the person leaves the page: the mutation is keyed, so coming
 * back shows it still running (useIsMutating), and its toast arrives wherever they are.
 */
export function HubSpotSyncPanel({ status, canConfigure }: HubSpotSyncPanelProps) {
  const qc = useQueryClient();
  const sync = useMutation({
    mutationKey: HUBSPOT_SYNC_KEY,
    mutationFn: hubspotService.sync,
    onSuccess: (result) => {
      const { kind, text } = describeSyncResult(result);
      toast[kind](text);
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not sync with HubSpot.')),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: HUBSPOT_LOG_KEY });
      // Every record's badge may have moved.
      void qc.invalidateQueries({ queryKey: HUBSPOT_RECORD_STATUS_KEY });
    },
  });
  const running = useIsMutating({ mutationKey: HUBSPOT_SYNC_KEY }) > 0;
  // Same key and fetch as the activity list, so this reuses its data.
  const logQ = useQuery({ queryKey: HUBSPOT_LOG_KEY, queryFn: () => hubspotService.syncLog(HUBSPOT_LOG_LIMIT) });
  const reconnect = needsSchemaReconnect(status, logQ.data ?? []);

  return (
    <section
      aria-label="HubSpot sync"
      className="flex flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Sync</h2>
      <p className="mt-1 text-xs text-stone-500">
        Each lead, prospect and customer becomes one HubSpot contact, linked to its company. When a lead converts, the
        same contact moves forward to Opportunity and then Customer. HubSpot also gets a StoneSuite group with the
        record&apos;s number, stage and status.
      </p>
      <p className="mt-2 text-xs text-stone-500">
        Name, email, phone, company, website and address edited on the HubSpot contact come back to StoneSuite, and the
        latest edit wins. For customers, the Sync rules on the Integrations page decide whether HubSpot may change them.
        New HubSpot contacts are not added, and stages only change in StoneSuite.
      </p>
      {reconnect && (
        <div className="mt-3">
          <ErrorNote role="status">
            StoneSuite does not have permission to add its own fields in HubSpot. Disconnect and connect again to grant
            it; until then records sync without the StoneSuite fields.
          </ErrorNote>
        </div>
      )}
      <HubSpotAutoSyncRow status={status} canConfigure={canConfigure} />
      {canConfigure && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={running}
            aria-label="Sync leads, prospects and customers with HubSpot now"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
            {running ? 'Syncing…' : 'Sync now'}
          </button>
          {running && (
            <p className="mt-2 text-xs text-stone-500" aria-live="polite">
              You can leave this page; the sync keeps going and tells you when it is done.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
