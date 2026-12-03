import { tenantClient } from '@/api/tenantClient';
import type {
  SalesforceCallbackParams,
  SalesforceLogEntry,
  SalesforceRecordResult,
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
  // Pushes one record now; an old lead/prospect sends the record it became.
  syncRecord: (id: string) =>
    tenantClient
      .post<{ success: boolean; result: SalesforceRecordResult }>(`${BASE}/sync/record`, { id })
      .then((r) => r.data.result),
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
