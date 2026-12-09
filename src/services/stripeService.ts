import { tenantClient } from '@/api/tenantClient';
import type { StripeKeys, StripeStatus } from '@/types/stripe';

const BASE = '/tenant/integrations/stripe';

type StatusResponse = { success: boolean; status: StripeStatus };

export const stripeService = {
  getStatus: () => tenantClient.get<StatusResponse>(BASE).then((r) => r.data.status),
  // The server checks the key with Stripe first and saves nothing if Stripe refuses it.
  connect: (keys: StripeKeys) => tenantClient.post<StatusResponse>(BASE, keys).then((r) => r.data.status),
  check: () => tenantClient.post<StatusResponse>(`${BASE}/check`).then((r) => r.data.status),
  disconnect: () => tenantClient.post<StatusResponse>(`${BASE}/disconnect`).then((r) => r.data.status),
};
