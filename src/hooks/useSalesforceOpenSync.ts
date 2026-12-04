import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CRM_RECORD_KEYS, SALESFORCE_LOG_KEY, SALESFORCE_PULL_KEY, SALESFORCE_RECORD_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import type { SalesforceRecordEntity } from '@/types/salesforce';

/** How long before opening the same kind of record asks again; the server keeps the same limit for everyone. */
const ASK_AGAIN_MS = 2 * 60_000;

/**
 * Brings in what changed in Salesforce when a lead, prospect or customer page opens. The
 * page shows what it has straight away, and its records are loaded again only if something
 * came in. It is a background extra: a tenant without Salesforce gets a quick "nothing
 * changed", and a failure is left to the Salesforce page's activity list.
 */
export function useSalesforceOpenSync(entityType: SalesforceRecordEntity): void {
  const qc = useQueryClient();
  useQuery({
    queryKey: [...SALESFORCE_PULL_KEY, entityType],
    queryFn: async () => {
      const changed = await salesforceService.pull(entityType);
      if (changed) {
        // A first load still under way may have read the records before the change, and
        // invalidating would settle for its answer: stop it so they are read again.
        await Promise.all(CRM_RECORD_KEYS.map((queryKey) => qc.cancelQueries({ queryKey })));
        [...CRM_RECORD_KEYS, SALESFORCE_LOG_KEY, SALESFORCE_RECORD_STATUS_KEY].forEach(
          (queryKey) => void qc.invalidateQueries({ queryKey }),
        );
      }
      return changed;
    },
    staleTime: ASK_AGAIN_MS,
    retry: false,
    refetchOnReconnect: false,
  });
}
