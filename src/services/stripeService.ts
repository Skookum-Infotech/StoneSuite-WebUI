import { tenantClient } from '@/api/tenantClient';
import { isPortalSession } from '@/store/useAuthStore';
import type { InvoicePayLink, StripeKeys, StripeStatus } from '@/types/stripe';

const BASE = '/tenant/integrations/stripe';

type StatusResponse = { success: boolean; status: StripeStatus };

export const stripeService = {
  getStatus: () => tenantClient.get<StatusResponse>(BASE).then((r) => r.data.status),
  // The server checks the key with Stripe first and saves nothing if Stripe refuses it.
  connect: (keys: StripeKeys) => tenantClient.post<StatusResponse>(BASE, keys).then((r) => r.data.status),
  check: () => tenantClient.post<StatusResponse>(`${BASE}/check`).then((r) => r.data.status),
  disconnect: () => tenantClient.post<StatusResponse>(`${BASE}/disconnect`).then((r) => r.data.status),

  // A portal customer reads their own invoice's link; only staff learn whether the
  // tenant takes online payments, so for a customer a link is the whole answer.
  getPayLink: (invoiceId: string): Promise<InvoicePayLink> => {
    if (isPortalSession()) {
      return tenantClient
        .get<{ success: boolean; url: string }>(`/portal/invoices/${invoiceId}/pay-link`)
        .then((r) => ({ enabled: Boolean(r.data.url), url: r.data.url }));
    }
    return tenantClient
      .get<{ success: boolean } & InvoicePayLink>(`/tenant/invoices/${invoiceId}/pay-link`)
      .then((r) => ({ enabled: r.data.enabled, url: r.data.url }));
  },
  createPayLink: (invoiceId: string): Promise<InvoicePayLink> =>
    tenantClient
      .post<{ success: boolean } & InvoicePayLink>(`/tenant/invoices/${invoiceId}/pay-link`)
      .then((r) => ({ enabled: r.data.enabled, url: r.data.url })),
};
