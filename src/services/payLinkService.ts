import { tenantClient } from '@/api/tenantClient';
import { isPortalSession } from '@/store/useAuthStore';
import type { InvoicePayLinks, PayProvider, ProviderPayLink } from '@/types/payLink';

type StaffResponse = { success: boolean; providers?: ProviderPayLink[] };
type PortalResponse = { success: boolean; links?: ProviderPayLink[] };

/** Only providers the tenant uses, so the UI never has to ask "is this one on?". */
const enabledOnly = (providers: ProviderPayLink[] = []): InvoicePayLinks => ({
  providers: providers.filter((p) => p.enabled),
});

export const payLinkService = {
  // A portal customer reads their own invoice's links; only staff learn whether a
  // provider is switched on, so for a customer a link is the whole answer.
  getPayLinks: (invoiceId: string): Promise<InvoicePayLinks> => {
    if (isPortalSession()) {
      return tenantClient
        .get<PortalResponse>(`/portal/invoices/${invoiceId}/pay-link`)
        .then((r) => enabledOnly(r.data.links?.filter((l) => l.url)));
    }
    return tenantClient
      .get<StaffResponse>(`/tenant/invoices/${invoiceId}/pay-link`)
      .then((r) => enabledOnly(r.data.providers));
  },
  // Makes (or refreshes) the link at one provider; the answer is every provider's state.
  createPayLink: (invoiceId: string, provider: PayProvider): Promise<InvoicePayLinks> =>
    tenantClient
      .post<StaffResponse>(`/tenant/invoices/${invoiceId}/pay-link`, undefined, { params: { provider } })
      .then((r) => enabledOnly(r.data.providers)),
};
