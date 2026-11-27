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
