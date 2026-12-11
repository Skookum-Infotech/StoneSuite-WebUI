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
  /**
   * When the provider first refused this connection — StoneSuite was removed on the
   * provider's side, or the grant expired. `connected` stays true (the server still
   * holds the connection) but nothing syncs until someone reconnects.
   */
  lostAt?: string;
  /**
   * Set when the provider refused StoneSuite's own app (deleted, or its client secret
   * rotated): an outage on StoneSuite's side that reconnecting cannot fix. It clears
   * by itself once a check works again.
   */
  appRefusedAt?: string;
  /** Scopes StoneSuite now asks for that this connection lacks; reconnecting grants them. */
  missingScopes?: string[];
  /** Records are pushed a few seconds after they change, and HubSpot contact edits come back. */
  autoSync?: boolean;
}

/** What HubSpot put on the redirect URL; posted to the backend untouched. */
export interface HubSpotCallbackParams {
  code: string;
  state: string;
}

/** One sync attempt, as GET /tenant/integrations/hubspot/log returns it. */
export interface HubSpotLogEntry {
  id: number;
  /** 'contact', 'company' or 'setup' (the StoneSuite fields in HubSpot). */
  objectType: string;
  /** 'push' (StoneSuite to HubSpot) or 'pull' (HubSpot to StoneSuite). */
  direction: string;
  /** The StoneSuite record's id. */
  localId?: string;
  /** The HubSpot object's id. */
  hsId?: string;
  status: 'ok' | 'error' | 'skipped';
  message?: string;
  createdAt: string;
}

/** What one "Sync now" did. */
export interface HubSpotSyncResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Records with no email or name to make a contact from. */
  skipped: number;
  failed: number;
  /** Records changed by contact edits made in HubSpot. */
  received?: number;
  /** Changed records left for the next run (one run is capped). */
  remaining: number;
  /** False when the StoneSuite fields could not be added in HubSpot. */
  customFields: boolean;
}

/** What sending one record did. */
export interface HubSpotRecordResult {
  action: 'created' | 'updated';
  contactId: string;
  companyId?: string;
  stage: string;
  /** Records changed by newer HubSpot edits, which are read before sending. */
  received?: number;
}

/** The record types HubSpot syncs. */
export type HubSpotRecordEntity = 'lead' | 'prospect' | 'customer';

/** Where one record stands with HubSpot, for the badge on its page. */
export interface HubSpotRecordStatus {
  id: string;
  /** `not_synced`: no HubSpot contact yet, and nothing has failed. */
  state: 'synced' | 'failed' | 'not_synced';
  contactId?: string;
  /** When the record was last sent to or received from HubSpot. */
  lastSyncedAt?: string;
  /** Why it failed; only on `failed`. */
  message?: string;
}

/** GET .../record-status. `connected` is false while HubSpot is not connected, with no records. */
export interface HubSpotRecordStatusResult {
  connected: boolean;
  hubId?: number;
  records: HubSpotRecordStatus[];
}
