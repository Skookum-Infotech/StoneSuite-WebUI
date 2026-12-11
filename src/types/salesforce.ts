/** A tenant's Salesforce connection, as GET /tenant/integrations/salesforce returns it. */
export interface SalesforceStatus {
  /** False while the server has no Salesforce app credentials. */
  configured: boolean;
  connected: boolean;
  /** The connected org's id (the first part of its identity URL). */
  orgId?: string;
  /** Where every API call for this org goes; can change if the org moves instances. */
  instanceUrl?: string;
  /** Scopes the org granted at install. */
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
  /** Records are pushed a few seconds after they change, and Salesforce edits come back. */
  autoSync?: boolean;
}

/** What Salesforce put on the redirect URL; posted to the backend untouched. */
export interface SalesforceCallbackParams {
  code: string;
  state: string;
}

/** One sync attempt, as GET /tenant/integrations/salesforce/log returns it. */
export interface SalesforceLogEntry {
  id: number;
  /** 'lead', 'account' or 'contact'. */
  objectType: string;
  /** 'push' (StoneSuite to Salesforce) or 'pull' (Salesforce to StoneSuite). */
  direction: string;
  /** The StoneSuite record's id. */
  localId?: string;
  /** The Salesforce object's id. */
  sfId?: string;
  status: 'ok' | 'error' | 'skipped';
  message?: string;
  createdAt: string;
}

/** What one "Sync now" did. */
export interface SalesforceSyncResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Records with no email or name to sync. */
  skipped: number;
  failed: number;
  /** Changed records left for the next run (one run is capped). */
  remaining: number;
  /** StoneSuite records changed by edits made in Salesforce. */
  received: number;
  /** Leads created here from new Salesforce Leads. */
  imported: number;
}

/** What sending one record did. */
export interface SalesforceRecordResult {
  /** 'unchanged': Salesforce already held everything. */
  action: 'created' | 'updated' | 'unchanged';
  /** The Lead id (lead stage) or Contact id (prospect/customer). */
  sfId: string;
  accountId?: string;
  stage: string;
  /** A Salesforce edit was brought in before sending. */
  received: boolean;
  /** Address parts this Salesforce org does not list, so they were not sent: "Country", "State". */
  leftOut?: string[];
}

/** The record types Salesforce syncs. */
export type SalesforceRecordEntity = 'lead' | 'prospect' | 'customer';

/** Where one record stands with Salesforce, for the badge on its page. */
export interface SalesforceRecordStatus {
  id: string;
  /** `not_synced`: not in Salesforce yet, and nothing has failed. */
  state: 'synced' | 'failed' | 'not_synced';
  /** Only while the record is still an unconverted Salesforce Lead. */
  leadId?: string;
  accountId?: string;
  contactId?: string;
  /** When the record was last sent to or received from Salesforce. */
  lastSyncedAt?: string;
  /** Why it failed; only on `failed`. */
  message?: string;
}

/** GET .../record-status. `connected` is false while Salesforce is not connected, with no records. */
export interface SalesforceRecordStatusResult {
  connected: boolean;
  instanceUrl?: string;
  records: SalesforceRecordStatus[];
}
