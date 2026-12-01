import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { quickbooksService } from '@/services/quickbooksService';
import {
  QUICKBOOKS_LOG_KEY,
  QUICKBOOKS_RECORD_STATUS_KEY,
  QUICKBOOKS_STATUS_KEY,
  summarizeSync,
  type SyncNoun,
} from '@/lib/quickbooksQuery';
import type { QuickBooksCustomerSyncResult, QuickBooksRecordEntity } from '@/types/quickbooks';

/** React Query key roots for the lists a sync can change (see each list page). */
const CRM_RECORDS_KEY = 'crm-records';
const CUSTOMER_KEY = 'customer';
const ITEMS_KEY = 'inventory-items';
const INVOICES_KEY = 'invoices';
const PAYMENTS_KEY = 'payments';
const CREDIT_MEMOS_KEY = 'creditMemos';
const REFUNDS_KEY = 'refunds';

/** The lists a sync of each record type may have changed. Payments and credit memos move an invoice's balance too. */
export const RECORD_LIST_KEYS: Record<QuickBooksRecordEntity, string[][]> = {
  customer: [[CRM_RECORDS_KEY, CUSTOMER_KEY]],
  item: [[ITEMS_KEY]],
  invoice: [[INVOICES_KEY]],
  payment: [[PAYMENTS_KEY], [INVOICES_KEY]],
  credit_memo: [[CREDIT_MEMOS_KEY], [INVOICES_KEY]],
  refund: [[REFUNDS_KEY]],
};

/** One entity's place in the run: what to call, and which lists it may have changed. */
interface SyncStep {
  noun: SyncNoun;
  call: () => Promise<QuickBooksCustomerSyncResult>;
  /** Query keys to refetch afterwards. */
  invalidates: string[][];
}

/**
 * The entities, in the order they must be synced. A record can only sync once the
 * records it points at have: an invoice needs its customer and its items in
 * QuickBooks, and a payment needs the invoices it pays. Syncing one entity on its
 * own skips everything whose dependencies are not there yet, which is why this is
 * one button and not six.
 */
const SYNC_STEPS: SyncStep[] = [
  { noun: 'Customers', call: () => quickbooksService.syncCustomers(), invalidates: RECORD_LIST_KEYS.customer },
  { noun: 'Items', call: () => quickbooksService.syncItems(), invalidates: RECORD_LIST_KEYS.item },
  { noun: 'Invoices', call: () => quickbooksService.syncInvoices(), invalidates: RECORD_LIST_KEYS.invoice },
  { noun: 'Payments', call: () => quickbooksService.syncPayments(), invalidates: RECORD_LIST_KEYS.payment },
  { noun: 'Credit memos', call: () => quickbooksService.syncCreditMemos(), invalidates: RECORD_LIST_KEYS.credit_memo },
  { noun: 'Refunds', call: () => quickbooksService.syncRefunds(), invalidates: RECORD_LIST_KEYS.refund },
];

/** The order as plain text, for the panel's explanation. */
export const ENTITY_ORDER_NOTE = SYNC_STEPS.map((s) => s.noun).join(' → ');

/** An empty tally, which each step's counts are added to. */
const EMPTY_RESULT: QuickBooksCustomerSyncResult = {
  sent: 0,
  received: 0,
  imported: 0,
  linked: 0,
  skipped: 0,
  failed: 0,
};

/** Adds one step's counts to the running total. */
function addResult(
  total: QuickBooksCustomerSyncResult,
  step: QuickBooksCustomerSyncResult,
): QuickBooksCustomerSyncResult {
  return {
    sent: total.sent + step.sent,
    received: total.received + step.received,
    imported: total.imported + step.imported,
    linked: total.linked + step.linked,
    skipped: total.skipped + step.skipped,
    failed: total.failed + step.failed,
  };
}

/** The one "Sync now" action on the QuickBooks page. */
export interface QuickBooksSyncAction {
  /** Runs every entity sync in dependency order. */
  run: () => void;
  pending: boolean;
  /** Which entity is syncing right now, for the button's label; null when idle. */
  current: SyncNoun | null;
  error: unknown;
}

/**
 * One sync covering every entity, run in the order above. The lists each step may
 * have changed are refreshed as it finishes, and the run ends with a single summary
 * rather than six toasts.
 */
export function useQuickBooksSync(): QuickBooksSyncAction {
  const qc = useQueryClient();
  const [current, setCurrent] = useState<SyncNoun | null>(null);

  const sync = useMutation({
    mutationFn: async () => {
      let total = EMPTY_RESULT;
      try {
        for (const step of SYNC_STEPS) {
          setCurrent(step.noun);
          total = addResult(total, await step.call());
          step.invalidates.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
        }
      } finally {
        setCurrent(null);
        // Success or failure, the backend logged what it did and the connection's
        // "last synced" may have moved.
        void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });
        void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
        // Every record's badge may have moved.
        void qc.invalidateQueries({ queryKey: QUICKBOOKS_RECORD_STATUS_KEY });
      }
      return total;
    },
    onSuccess: (total) => {
      const message = summarizeSync(total, 'Everything');
      // Skips and failures are explained in Needs attention, so point there.
      if (total.failed > 0 || total.skipped > 0) toast.warning(`${message}. See recent activity for details.`);
      else toast.success(message);
    },
  });

  return { run: () => sync.mutate(), pending: sync.isPending, current, error: sync.error };
}
