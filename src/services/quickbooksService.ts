import { tenantClient } from '@/api/tenantClient';
import type { QuickBooksStatus } from '@/types/quickbooks';

const BASE = '/tenant/integrations/quickbooks';

export interface QuickBooksCallbackParams {
  code: string;
  state: string;
  realmId: string;
}

export const quickbooksService = {
  getStatus: () =>
    tenantClient
      .get<{ success: boolean; status: QuickBooksStatus }>(BASE)
      .then((r) => r.data.status),
  // Returns the Intuit consent URL; the caller navigates the browser to it.
  connect: () =>
    tenantClient
      .post<{ success: boolean; authUrl: string }>(`${BASE}/connect`)
      .then((r) => r.data.authUrl),
  // Posts what Intuit put on the redirect URL. The backend checks the single-use
  // state, so these values are passed through untouched.
  completeCallback: (params: QuickBooksCallbackParams) =>
    tenantClient
      .post<{ success: boolean; status: QuickBooksStatus }>(`${BASE}/callback`, params)
      .then((r) => r.data.status),
  disconnect: () =>
    tenantClient
      .post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`)
      .then((r) => r.data.revoked),
};
