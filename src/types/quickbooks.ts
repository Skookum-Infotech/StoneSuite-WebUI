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
}
