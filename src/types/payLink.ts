// Online payment for an invoice. A tenant can take it through more than one provider;
// each connected one gives the invoice its own link, and the payer picks.

export type PayProvider = 'stripe' | 'square';

export interface ProviderPayLink {
  provider: PayProvider;
  /** The tenant takes online payments through this provider. */
  enabled: boolean;
  /** '' when this invoice has no link from the provider. */
  url: string;
}

export interface InvoicePayLinks {
  /** Only providers the tenant takes payments through. */
  providers: ProviderPayLink[];
}
