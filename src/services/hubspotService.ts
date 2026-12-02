import { tenantClient } from '@/api/tenantClient';
import type { HubSpotCallbackParams, HubSpotStatus } from '@/types/hubspot';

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
  // Resolves to whether HubSpot confirmed the revoke; the local disconnect happens either way.
  disconnect: () =>
    tenantClient
      .post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`)
      .then((r) => r.data.revoked),
};
