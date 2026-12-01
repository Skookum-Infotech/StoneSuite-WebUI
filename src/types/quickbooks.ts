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
