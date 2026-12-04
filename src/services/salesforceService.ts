import { tenantClient } from '@/api/tenantClient';
import type {
  SalesforceCallbackParams,
  SalesforceLogEntry,
  SalesforceRecordEntity,
  SalesforceRecordResult,
  SalesforceRecordStatusResult,
  SalesforceStatus,
  SalesforceSyncResult,
} from '@/types/salesforce';

const BASE = '/tenant/integrations/salesforce';

export const salesforceService = {
  getStatus: () =>
    tenantClient
      .get<{ success: boolean; status: SalesforceStatus }>(BASE)
      .then((r) => r.data.status),
  // Returns the Salesforce consent URL; the caller navigates the browser to it.
  connect: () =>
    tenantClient
      .post<{ success: boolean; authUrl: string }>(`${BASE}/connect`)
      .then((r) => r.data.authUrl),
  // Posts what Salesforce put on the redirect URL. The backend checks the single-use
  // state (and its PKCE verifier), so these values are passed through untouched.
  completeCallback: (params: SalesforceCallbackParams) =>
    tenantClient
      .post<{ success: boolean; status: SalesforceStatus }>(`${BASE}/callback`, params)
      .then((r) => r.data.status),
  // Live read through the stored tokens; proves the connection still works.
  check: () => tenantClient.post<{ success: boolean }>(`${BASE}/check`).then((r) => r.data.success),
  // Pushes every lead, prospect and customer that changed since its last push.
  sync: () =>
    tenantClient
      .post<{ success: boolean; result: SalesforceSyncResult }>(`${BASE}/sync`)
      .then((r) => r.data.result),
  // Brings in what changed in Salesforce; the server does it at most once every couple of
  // minutes. Resolves to whether any record here changed.
  pull: (entityType: SalesforceRecordEntity) =>
    tenantClient
      .post<{ success: boolean; changed: boolean }>(`${BASE}/pull`, undefined, { params: { entityType } })
      .then((r) => r.data.changed),
  // Pushes one record now; an old lead/prospect sends the record it became.
  syncRecord: (id: string) =>
    tenantClient
      .post<{ success: boolean; result: SalesforceRecordResult }>(`${BASE}/sync/record`, { id })
      .then((r) => r.data.result),
  // Where each record stands with Salesforce, for the badge on its page. The server caps it at 100 ids.
  recordStatus: (entityType: SalesforceRecordEntity, ids: string[]) =>
    tenantClient
      .get<{ success: boolean } & SalesforceRecordStatusResult>(`${BASE}/record-status`, {
        params: { entityType, ids: ids.join(',') },
      })
      .then((r): SalesforceRecordStatusResult => ({
        connected: r.data.connected,
        instanceUrl: r.data.instanceUrl,
        records: r.data.records,
      })),
  // Turns automatic syncing on or off; answers with the refreshed status.
  setAutoSync: (enabled: boolean) =>
    tenantClient
      .put<{ success: boolean; status: SalesforceStatus }>(`${BASE}/auto-sync`, { enabled })
      .then((r) => r.data.status),
  syncLog: (limit: number) =>
    tenantClient
      .get<{ success: boolean; entries: SalesforceLogEntry[] }>(`${BASE}/log`, { params: { limit } })
      .then((r) => r.data.entries),
  // Resolves to whether Salesforce confirmed the revoke; the local disconnect happens either way.
  disconnect: () =>
    tenantClient
      .post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`)
      .then((r) => r.data.revoked),
};
