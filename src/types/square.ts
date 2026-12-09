// Square (Configuration > Integrations): each tenant takes online payments through their
// own Square account. Everything in Square belongs to one Location. The server never
// sends a token or signature key back.

export type SquareEnvironment = 'sandbox' | 'production';

export interface SquareStatus {
  connected: boolean;
  /** Payment links are being created. */
  ready: boolean;
  environment?: SquareEnvironment;
  /** Last characters of the saved token. */
  tokenHint?: string;
  state?: 'active' | 'auth_error';
  message?: string;
  connectedAt?: string;
  /** '' until a location is chosen (an account with several locations). */
  locationId?: string;
  locationName?: string;
  locationCurrency?: string;
  /** Where Square must post this tenant's payment events. */
  webhookUrl: string;
  /** The server can register that address in Square itself. */
  autoWebhook: boolean;
  hasWebhookKey: boolean;
  webhookError?: string;
  lastEventAt?: string;
}

export interface SquareLocation {
  id: string;
  name: string;
  currency: string;
}

export interface SquareConnectInput {
  /** Blank keeps the saved token. */
  accessToken: string;
  environment: SquareEnvironment;
  /** Blank lets the server keep the saved one or take the account's only location. */
  locationId: string;
  /** Blank lets the server register the webhook where it can. */
  webhookKey: string;
}
