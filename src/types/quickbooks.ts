/** One sync attempt (push, pull, or a connection check) from the QuickBooks sync log. */
export interface QuickBooksLogEntry {
  id: number;
  entityType: string;
  direction: 'push' | 'pull' | 'check';
  localId?: string;
  qboId?: string;
  status: 'ok' | 'error';
  message?: string;
  createdAt: string;
  /** A failure someone cleared from Needs attention; it is still in the log. */
  dismissed?: boolean;
}

export interface QuickBooksCheckResult {
  companyName: string;
  country?: string;
}

/** What one customer sync did, as POST .../sync/customers returns it. */
export interface QuickBooksCustomerSyncResult {
  /** StoneSuite changes written to QuickBooks. */
  sent: number;
  /** QuickBooks changes written to StoneSuite. */
  received: number;
  /** QuickBooks-only customers created here as Draft. */
  imported: number;
  /** Existing pairs matched by name for the first time. */
  linked: number;
  /** Not synced; the reason is in the activity log. */
  skipped: number;
  /** Errors; the reason is in the activity log. */
  failed: number;
}

/** A tenant's QuickBooks Online connection, as GET /tenant/integrations/quickbooks returns it. */
export interface QuickBooksStatus {
  /** False while the server has no Intuit credentials — connecting is impossible. */
  configured: boolean;
  environment: string;
  connected: boolean;
  realmId?: string;
  companyName?: string;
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
  refreshExpiresAt?: string;
  /** True when syncs run on their own (daily, and after a customer is approved). */
  autoSync: boolean;
  /**
   * True when this server receives Intuit's notifications, so a change made in
   * QuickBooks reaches StoneSuite within seconds instead of waiting for a sync.
   * It is a server setting, not a tenant one.
   */
  webhooks?: boolean;
  /** When the last customer sync finished cleanly; absent before the first. */
  lastSyncedAt?: string;
}

/** The record types that have a QuickBooks sync state of their own (the badge's entity types). */
export type QuickBooksRecordEntity = 'customer' | 'item' | 'invoice' | 'payment' | 'credit_memo' | 'refund';

/**
 * Where one record stands with QuickBooks: `synced` (linked, nothing wrong), `failed`
 * (the newest sync attempt went wrong and has not been put right), `not_synced` (not
 * in QuickBooks yet and nothing has failed).
 */
export type QuickBooksRecordState = 'synced' | 'failed' | 'not_synced';

export interface QuickBooksRecordStatus {
  id: string;
  state: QuickBooksRecordState;
  qboId?: string;
  /** When the record was last sent to or received from QuickBooks. */
  lastSyncedAt?: string;
  /** Why it failed; only on `failed`. */
  message?: string;
}

/** POST .../sync/record: what the run did, and where the record stands afterwards. */
export interface QuickBooksRecordSyncResult {
  result: QuickBooksCustomerSyncResult;
  record: QuickBooksRecordStatus | null;
}

/** GET .../accounts. `accountIds` are the StoneSuite accounts QuickBooks has a counterpart for. */
export interface QuickBooksMatchedAccounts {
  connected: boolean;
  accountIds: string[];
}

/** GET .../record-status. `connected` is false while QuickBooks is not connected, with no records. */
export interface QuickBooksRecordStatusResult {
  connected: boolean;
  records: QuickBooksRecordStatus[];
}
