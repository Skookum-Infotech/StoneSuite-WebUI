/** A tenant's HubSpot connection, as GET /tenant/integrations/hubspot returns it. */
export interface HubSpotStatus {
  /** False while the server has no HubSpot app credentials. */
  configured: boolean;
  connected: boolean;
  /** The connected HubSpot account's id (its "portal id"). */
  hubId?: number;
  /** The account's HubSpot domain, e.g. "app-na2.hubspot.com". */
  hubDomain?: string;
  /** Scopes the account granted at install. */
  scopes?: string[];
  connectedAt?: string;
  connectedBy?: string;
}

/** What HubSpot put on the redirect URL; posted to the backend untouched. */
export interface HubSpotCallbackParams {
  code: string;
  state: string;
}
