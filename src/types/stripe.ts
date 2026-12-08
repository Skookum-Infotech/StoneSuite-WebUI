// Stripe (Configuration > Integrations): each tenant takes online payments through their
// own Stripe account. The server never sends a key or signing secret back.

export type StripeMode = 'test' | 'live';

export interface StripeStatus {
  connected: boolean;
  /** Payment links are being created. */
  ready: boolean;
  mode?: StripeMode;
  /** Last characters of the saved key. */
  keyHint?: string;
  state?: 'active' | 'auth_error';
  message?: string;
  connectedAt?: string;
  /** Where Stripe must post this tenant's payment events. */
  webhookUrl: string;
  /** The server can register that address in Stripe itself. */
  autoWebhook: boolean;
  hasWebhookSecret: boolean;
  webhookError?: string;
  lastEventAt?: string;
}

export interface StripeKeys {
  /** Blank keeps the saved key. */
  secretKey: string;
  /** Blank lets the server register the webhook where it can. */
  webhookSecret: string;
}

export interface InvoicePayLink {
  /** The tenant takes online payments. */
  enabled: boolean;
  /** '' when this invoice has no link. */
  url: string;
}
