import { tenantClient } from '@/api/tenantClient';
import type {
  HubSpotCallbackParams,
  HubSpotLogEntry,
  HubSpotRecordEntity,
  HubSpotRecordResult,
  HubSpotRecordStatusResult,
  HubSpotStatus,
  HubSpotSyncResult,
} from '@/types/hubspot';

const BASE = '/tenant/integrations/hubspot';

export const hubspotService = {
  getStatus: () =>
    tenantClient
      .get<{ success: boolean; status: HubSpotStatus }>(BASE)
      .then((r) => r.data.status),
  // Returns the HubSpot consent URL; the caller navigates the browser to it.
  connect: () =>
    tenantClient
      .post<{ success: boolean; authUrl: string }>(`${BASE}/connect`)
      .then((r) => r.data.authUrl),
  // Posts what HubSpot put on the redirect URL. The backend checks the single-use
  // state, so these values are passed through untouched.
  completeCallback: (params: HubSpotCallbackParams) =>
    tenantClient
      .post<{ success: boolean; status: HubSpotStatus }>(`${BASE}/callback`, params)
      .then((r) => r.data.status),
  // Live read through the stored tokens; proves the connection still works.
  check: () => tenantClient.post<{ success: boolean }>(`${BASE}/check`).then((r) => r.data.success),
  // Pushes every lead, prospect and customer that changed since its last push.
  sync: () =>
    tenantClient
      .post<{ success: boolean; result: HubSpotSyncResult }>(`${BASE}/sync`)
      .then((r) => r.data.result),
  // Pushes one record now; an old lead/prospect sends the record it became.
  syncRecord: (id: string) =>
    tenantClient
      .post<{ success: boolean; result: HubSpotRecordResult }>(`${BASE}/sync/record`, { id })
      .then((r) => r.data.result),
  // Where each record stands with HubSpot, for the badge on its page. The server caps it at 100 ids.
  recordStatus: (entityType: HubSpotRecordEntity, ids: string[]) =>
    tenantClient
      .get<{ success: boolean } & HubSpotRecordStatusResult>(`${BASE}/record-status`, {
        params: { entityType, ids: ids.join(',') },
      })
      .then((r): HubSpotRecordStatusResult => ({
        connected: r.data.connected,
        hubId: r.data.hubId,
        records: r.data.records,
      })),
  // Turns automatic pushing on or off; answers with the refreshed status.
  setAutoSync: (enabled: boolean) =>
    tenantClient
      .put<{ success: boolean; status: HubSpotStatus }>(`${BASE}/auto-sync`, { enabled })
      .then((r) => r.data.status),
  syncLog: (limit: number) =>
    tenantClient
      .get<{ success: boolean; entries: HubSpotLogEntry[] }>(`${BASE}/log`, { params: { limit } })
      .then((r) => r.data.entries),
  // Resolves to whether HubSpot confirmed the revoke; the local disconnect happens either way.
  disconnect: () =>
    tenantClient
      .post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`)
      .then((r) => r.data.revoked),
};
