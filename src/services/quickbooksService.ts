import { tenantClient } from '@/api/tenantClient';
import type {
  QuickBooksCheckResult,
  QuickBooksCustomerSyncResult,
  QuickBooksLogEntry,
  QuickBooksMatchedAccounts,
  QuickBooksRecordEntity,
  QuickBooksRecordSyncResult,
  QuickBooksRecordStatusResult,
  QuickBooksStatus,
} from '@/types/quickbooks';

const BASE = '/tenant/integrations/quickbooks';

export interface QuickBooksCallbackParams {
  code: string;
  state: string;
  realmId: string;
}

export const quickbooksService = {
  getStatus: () =>
    tenantClient
      .get<{ success: boolean; status: QuickBooksStatus }>(BASE)
      .then((r) => r.data.status),
  // Returns the Intuit consent URL; the caller navigates the browser to it.
  connect: () =>
    tenantClient
      .post<{ success: boolean; authUrl: string }>(`${BASE}/connect`)
      .then((r) => r.data.authUrl),
  // Posts what Intuit put on the redirect URL. The backend checks the single-use
  // state, so these values are passed through untouched.
  completeCallback: (params: QuickBooksCallbackParams) =>
    tenantClient
      .post<{ success: boolean; status: QuickBooksStatus }>(`${BASE}/callback`, params)
      .then((r) => r.data.status),
  // Live CompanyInfo call through the stored tokens; proves the connection still works.
  check: () =>
    tenantClient
      .post<{ success: boolean; companyName: string; country?: string }>(`${BASE}/check`)
      .then((r): QuickBooksCheckResult => ({ companyName: r.data.companyName, country: r.data.country })),
  // One two-way customer sync (newest edit wins); the result counts what happened.
  syncCustomers: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/customers`)
      .then((r) => r.data.result),
  // One two-way item sync (newest edit wins); the result counts what happened.
  syncItems: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/items`)
      .then((r) => r.data.result),
  // One two-way invoice sync (newest edit wins); the result counts what happened.
  // Customers and items should be synced first: an invoice only goes once both are linked.
  syncInvoices: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/invoices`)
      .then((r) => r.data.result),
  // One two-way payment sync (newest edit wins); the result counts what happened.
  // Customers and invoices should be synced first: a payment only goes once both are linked.
  syncPayments: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/payments`)
      .then((r) => r.data.result),
  // One two-way credit memo sync (newest edit wins), including where each credit was
  // applied to an invoice; the result counts what happened. Customers, items and invoices
  // should be synced first.
  syncCreditMemos: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/credit-memos`)
      .then((r) => r.data.result),
  // One two-way refund sync (StoneSuite's sent refunds against QuickBooks refund receipts,
  // newest edit wins); the result counts what happened. Customers should be synced first.
  syncRefunds: () =>
    tenantClient
      .post<{ success: boolean; result: QuickBooksCustomerSyncResult }>(`${BASE}/sync/refunds`)
      .then((r) => r.data.result),
  // Turns the automatic syncs on or off; answers with the refreshed status.
  setAutoSync: (enabled: boolean) =>
    tenantClient
      .put<{ success: boolean; status: QuickBooksStatus }>(`${BASE}/auto-sync`, { enabled })
      .then((r) => r.data.status),
  syncLog: (limit?: number) =>
    tenantClient
      .get<{ success: boolean; entries: QuickBooksLogEntry[] }>(`${BASE}/sync-log`, { params: { limit } })
      .then((r) => r.data.entries),
  // Hides the failures logged so far from Needs attention. Nothing is deleted, and a problem
  // that happens again shows up again.
  clearAttention: () => tenantClient.post<{ success: boolean }>(`${BASE}/sync-log/clear`).then(() => undefined),
  // Where each named record stands with QuickBooks, for the sync badge. One call serves a
  // detail page (one id) or a list page (its visible rows); the server caps it at 100 ids.
  recordStatus: (entityType: QuickBooksRecordEntity, ids: string[]) =>
    tenantClient
      .get<{ success: boolean } & QuickBooksRecordStatusResult>(`${BASE}/record-status`, {
        params: { entityType, ids: ids.join(',') },
      })
      .then((r): QuickBooksRecordStatusResult => ({ connected: r.data.connected, records: r.data.records })),
  // Syncs one record with QuickBooks, linking what it points at that QuickBooks lacks first.
  // Answers with where the record stands afterwards.
  syncRecord: (entityType: QuickBooksRecordEntity, id: string) =>
    tenantClient
      .post<{ success: boolean } & QuickBooksRecordSyncResult>(`${BASE}/sync/record`, { entityType, id })
      .then((r): QuickBooksRecordSyncResult => ({ result: r.data.result, record: r.data.record })),
  // The StoneSuite accounts QuickBooks has a counterpart for; the item form offers only those.
  matchedAccounts: () =>
    tenantClient
      .get<{ success: boolean } & QuickBooksMatchedAccounts>(`${BASE}/accounts`)
      .then((r): QuickBooksMatchedAccounts => ({ connected: r.data.connected, accountIds: r.data.accountIds })),
  disconnect: () =>
    tenantClient
      .post<{ success: boolean; revoked: boolean }>(`${BASE}/disconnect`)
      .then((r) => r.data.revoked),
};
