import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { quickbooksService } from '@/services/quickbooksService';
import { QUICKBOOKS_LOG_KEY, QUICKBOOKS_STATUS_KEY, summarizeSync, type SyncNoun } from '@/lib/quickbooksQuery';
import type { QuickBooksCustomerSyncResult } from '@/types/quickbooks';

/** React Query key roots for the lists a sync can change (see each list page). */
const CRM_RECORDS_KEY = 'crm-records';
const CUSTOMER_KEY = 'customer';
const ITEMS_KEY = 'inventory-items';
const INVOICES_KEY = 'invoices';
const PAYMENTS_KEY = 'payments';
const CREDIT_MEMOS_KEY = 'creditMemos';
const REFUNDS_KEY = 'refunds';

/** One "Sync … now" action on the QuickBooks page. */
export interface QuickBooksSyncAction {
  id: string;
  noun: SyncNoun;
  /** Plain words for what the sync moves, shown on its card. */
  blurb: string;
  run: () => void;
  pending: boolean;
  error: unknown;
}

/**
 * The six per-entity syncs, each a mutation that says what it did and refreshes the
 * lists it may have changed. Payments and credit memos also refresh invoices, since
 * both move an invoice's balance.
 */
export function useQuickBooksSync(): QuickBooksSyncAction[] {
  const qc = useQueryClient();

  const onSynced = (r: QuickBooksCustomerSyncResult, noun: SyncNoun, listKeys: readonly string[][]) => {
    const message = summarizeSync(r, noun);
    // Skips and failures are explained in Recent activity, so point there.
    if (r.failed > 0 || r.skipped > 0) toast.warning(`${message}. See recent activity for details.`);
    else toast.success(message);
    listKeys.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
    void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
  };
  // Success or failure, the backend logged what it did.
  const refreshLog = () => void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });

  const customers = useMutation({
    mutationFn: quickbooksService.syncCustomers,
    onSuccess: (r) => onSynced(r, 'Customers', [[CRM_RECORDS_KEY, CUSTOMER_KEY]]),
    onSettled: refreshLog,
  });
  const items = useMutation({
    mutationFn: quickbooksService.syncItems,
    onSuccess: (r) => onSynced(r, 'Items', [[ITEMS_KEY]]),
    onSettled: refreshLog,
  });
  const invoices = useMutation({
    mutationFn: quickbooksService.syncInvoices,
    onSuccess: (r) => onSynced(r, 'Invoices', [[INVOICES_KEY]]),
    onSettled: refreshLog,
  });
  const payments = useMutation({
    mutationFn: quickbooksService.syncPayments,
    onSuccess: (r) => onSynced(r, 'Payments', [[PAYMENTS_KEY], [INVOICES_KEY]]),
    onSettled: refreshLog,
  });
  const creditMemos = useMutation({
    mutationFn: quickbooksService.syncCreditMemos,
    onSuccess: (r) => onSynced(r, 'Credit memos', [[CREDIT_MEMOS_KEY], [INVOICES_KEY]]),
    onSettled: refreshLog,
  });
  const refunds = useMutation({
    mutationFn: quickbooksService.syncRefunds,
    onSuccess: (r) => onSynced(r, 'Refunds', [[REFUNDS_KEY]]),
    onSettled: refreshLog,
  });

  return [
    { id: 'customers', noun: 'Customers', blurb: 'Customer records, both ways.', run: () => customers.mutate(), pending: customers.isPending, error: customers.error },
    { id: 'items', noun: 'Items', blurb: 'Catalog items used on invoice lines.', run: () => items.mutate(), pending: items.isPending, error: items.error },
    { id: 'invoices', noun: 'Invoices', blurb: 'Invoices once they are sent to the customer.', run: () => invoices.mutate(), pending: invoices.isPending, error: invoices.error },
    { id: 'payments', noun: 'Payments', blurb: 'Payments, including ones recorded in QuickBooks.', run: () => payments.mutate(), pending: payments.isPending, error: payments.error },
    { id: 'credit-memos', noun: 'Credit memos', blurb: 'Credit memos and where they were applied.', run: () => creditMemos.mutate(), pending: creditMemos.isPending, error: creditMemos.error },
    { id: 'refunds', noun: 'Refunds', blurb: 'Refunds paid back to customers.', run: () => refunds.mutate(), pending: refunds.isPending, error: refunds.error },
  ];
}
