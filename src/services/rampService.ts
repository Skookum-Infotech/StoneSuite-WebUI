import { tenantClient } from '@/api/tenantClient';
import type {
  RampCallbackParams,
  RampLogEntry,
  RampOwner,
  RampRecordEntity,
  RampRecordResult,
  RampRecordStatusResult,
  RampStatus,
  RampSyncResult,
} from '@/types/ramp';

const BASE = '/tenant/integrations/ramp';

export const rampService = {
  getStatus: () => tenantClient.get<{ success: boolean; status: RampStatus }>(BASE).then((r) => r.data.status),
  // Returns the Ramp consent URL; the caller navigates the browser to it.
  connect: () => tenantClient.post<{ success: boolean; authUrl: string }>(`${BASE}/connect`).then((r) => r.data.authUrl),
  // Posts what Ramp put on the redirect URL. The backend checks the single-use state.
  completeCallback: (params: RampCallbackParams) =>
    tenantClient
      .post<{ success: boolean; status: RampStatus }>(`${BASE}/callback`, params)
      .then((r) => r.data.status),
  // Live read through the stored tokens; proves the connection still works.
  check: () => tenantClient.post<{ success: boolean }>(`${BASE}/check`).then((r) => r.data.success),
  // Brings in Ramp's changes and sends the approved bills Ramp does not have.
  sync: () => tenantClient.post<{ success: boolean; result: RampSyncResult }>(`${BASE}/sync`).then((r) => r.data.result),
  // Brings in what changed in Ramp; the server does it at most once every couple of
  // minutes. Resolves to whether anything here changed.
  pull: () => tenantClient.post<{ success: boolean; changed: boolean }>(`${BASE}/pull`).then((r) => r.data.changed),
  syncRecord: (entityType: RampRecordEntity, id: string) =>
    tenantClient
      .post<{ success: boolean; result: RampRecordResult }>(`${BASE}/sync/record`, { id, entityType })
      .then((r) => r.data.result),
  // The server caps it at 100 ids.
  recordStatus: (entityType: RampRecordEntity, ids: string[]) =>
    tenantClient
      .get<{ success: boolean } & RampRecordStatusResult>(`${BASE}/record-status`, {
        params: { entityType, ids: ids.join(',') },
      })
      .then((r): RampRecordStatusResult => ({ connected: r.data.connected, records: r.data.records })),
  // Turns automatic syncing on or off; answers with the refreshed status.
  setAutoSync: (enabled: boolean) =>
    tenantClient
      .put<{ success: boolean; status: RampStatus }>(`${BASE}/auto-sync`, { enabled })
      .then((r) => r.data.status),
  // The active users of the Ramp business; refused until the connection may read them.
  vendorOwners: () =>
    tenantClient.get<{ success: boolean; owners: RampOwner[] }>(`${BASE}/vendor-owners`).then((r) => r.data.owners),
  // '' chooses nobody; answers with the refreshed status.
  setVendorOwner: (userId: string) =>
    tenantClient
      .put<{ success: boolean; status: RampStatus }>(`${BASE}/vendor-owner`, { userId })
      .then((r) => r.data.status),
  // (Re)makes Ramp's webhook so changes there arrive as they happen; answers with the refreshed status.
  setUpWebhook: () =>
    tenantClient.post<{ success: boolean; status: RampStatus }>(`${BASE}/webhook`).then((r) => r.data.status),
  syncLog: (limit: number) =>
    tenantClient
      .get<{ success: boolean; entries: RampLogEntry[] }>(`${BASE}/log`, { params: { limit } })
      .then((r) => r.data.entries),
  // Resolves to whether Ramp confirmed the revoke; the local disconnect happens either way.
  disconnect: () =>
    tenantClient.post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`).then((r) => r.data.revoked),
};
