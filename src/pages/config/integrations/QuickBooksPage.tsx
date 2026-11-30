import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { quickbooksService } from '@/services/quickbooksService';
import { QUICKBOOKS_LOG_KEY, QUICKBOOKS_STATUS_KEY, summarizeSync, type SyncNoun } from '@/lib/quickbooksQuery';
import type { QuickBooksCustomerSyncResult } from '@/types/quickbooks';
import { DisconnectQuickBooksDialog } from './DisconnectQuickBooksDialog';
import { QuickBooksAutoSyncRow } from './QuickBooksAutoSyncRow';
import { QuickBooksActivityList } from './QuickBooksActivityList';

/** React Query key roots for the CRM customer list (see CrmRecordTable). */
const CRM_RECORDS_KEY = 'crm-records';
const CUSTOMER_KEY = 'customer';
/** React Query key root for the inventory item list. */
const ITEMS_KEY = 'inventory-items';
/** React Query key root for the invoice list. */
const INVOICES_KEY = 'invoices';
/** React Query key root for the payment list. */
const PAYMENTS_KEY = 'payments';
/** React Query key root for the credit memo list. */
const CREDIT_MEMOS_KEY = 'creditMemos';
/** React Query key root for the refund list. */
const REFUNDS_KEY = 'refunds';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function formatDate(iso?: string): string {
  return iso ? dateFmt.format(new Date(iso)) : '—';
}

export default function QuickBooksPage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission('integration', 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: QUICKBOOKS_STATUS_KEY, queryFn: quickbooksService.getStatus });

  const connect = useMutation({
    mutationFn: quickbooksService.connect,
    // Hand the browser to Intuit; it comes back to /config/integrations/quickbooks/callback.
    onSuccess: (authUrl) => window.location.assign(authUrl),
  });

  const disconnect = useMutation({
    mutationFn: quickbooksService.disconnect,
    onSuccess: (revoked) => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
      toast.success(
        revoked
          ? 'QuickBooks disconnected.'
          : 'QuickBooks disconnected here. Access could not be revoked at Intuit — remove StoneSuite from your QuickBooks connected apps.',
      );
    },
  });

  const check = useMutation({
    mutationFn: quickbooksService.check,
    onSuccess: (r) => toast.success(`QuickBooks answered: ${r.companyName || 'connection is working'}.`),
    // Success or failure, the backend logged the attempt.
    onSettled: () => void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY }),
  });

  // Shared by both syncs: say what happened, and refresh what it may have changed.
  const onSynced = (r: QuickBooksCustomerSyncResult, noun: SyncNoun, listKey: readonly string[]) => {
    const message = summarizeSync(r, noun);
    // Skips and failures are explained in Recent activity, so point there.
    if (r.failed > 0 || r.skipped > 0) toast.warning(`${message}. See recent activity for details.`);
    else toast.success(message);
    void qc.invalidateQueries({ queryKey: listKey });
    void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
  };
  // Success or failure, the backend logged what it did.
  const refreshLog = () => void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });

  const syncCustomers = useMutation({
    mutationFn: quickbooksService.syncCustomers,
    onSuccess: (r) => onSynced(r, 'Customers', [CRM_RECORDS_KEY, CUSTOMER_KEY]),
    onSettled: refreshLog,
  });

  const syncItems = useMutation({
    mutationFn: quickbooksService.syncItems,
    onSuccess: (r) => onSynced(r, 'Items', [ITEMS_KEY]),
    onSettled: refreshLog,
  });

  const syncInvoices = useMutation({
    mutationFn: quickbooksService.syncInvoices,
    onSuccess: (r) => onSynced(r, 'Invoices', [INVOICES_KEY]),
    onSettled: refreshLog,
  });

  const syncPayments = useMutation({
    mutationFn: quickbooksService.syncPayments,
    onSuccess: (r) => {
      // Payments change invoice balances too, so both lists are refreshed.
      onSynced(r, 'Payments', [PAYMENTS_KEY]);
      void qc.invalidateQueries({ queryKey: [INVOICES_KEY] });
    },
    onSettled: refreshLog,
  });

  const syncCreditMemos = useMutation({
    mutationFn: quickbooksService.syncCreditMemos,
    onSuccess: (r) => {
      // Applying a credit changes the invoice's balance too, so both lists are refreshed.
      onSynced(r, 'Credit memos', [CREDIT_MEMOS_KEY]);
      void qc.invalidateQueries({ queryKey: [INVOICES_KEY] });
    },
    onSettled: refreshLog,
  });

  const syncRefunds = useMutation({
    mutationFn: quickbooksService.syncRefunds,
    onSuccess: (r) => onSynced(r, 'Refunds', [REFUNDS_KEY]),
    onSettled: refreshLog,
  });

  const status = statusQ.data;

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader title="QuickBooks" subtitle="Connect your QuickBooks Online company to StoneSuite." />

      <section className="max-w-2xl rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
        <div className="mb-4 flex items-start gap-3 border-b border-stone-100 pb-4 dark:border-stone-800">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-brand-dark">
            <Link2 className="size-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-stone-950 dark:text-white">QuickBooks Online</h2>
            <p className="mt-1 text-xs text-stone-500">
              Connecting authorizes StoneSuite to read and write accounting data in one QuickBooks company. You will
              be sent to Intuit to sign in and choose the company, then brought back here.
            </p>
          </div>
        </div>

        {statusQ.isLoading ? (
          <Spinner label="Loading QuickBooks connection…" />
        ) : statusQ.error ? (
          <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the QuickBooks connection.')}</ErrorNote>
        ) : status && !status.configured ? (
          <ErrorNote role="status">
            QuickBooks is not set up on this server yet. Ask your StoneSuite administrator to add the Intuit app
            credentials.
          </ErrorNote>
        ) : status?.connected ? (
          <>
            <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
              <dt className="text-stone-500">Company</dt>
              <dd className="font-semibold text-stone-900 dark:text-white">{status.companyName || '—'}</dd>
              <dt className="text-stone-500">Company ID</dt>
              <dd className="text-stone-900 dark:text-white">{status.realmId}</dd>
              <dt className="text-stone-500">Environment</dt>
              <dd className="capitalize text-stone-900 dark:text-white">{status.environment}</dd>
              <dt className="text-stone-500">Connected</dt>
              <dd className="text-stone-900 dark:text-white">
                {formatDate(status.connectedAt)}
                {status.connectedBy ? ` by ${status.connectedBy}` : ''}
              </dd>
              <dt className="text-stone-500">Access renews by</dt>
              <dd className="text-stone-900 dark:text-white">{formatDate(status.refreshExpiresAt)}</dd>
            </dl>
            <QuickBooksAutoSyncRow status={status} canConfigure={canConfigure} />
            {canConfigure && (
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => syncCustomers.mutate()}
                  disabled={syncCustomers.isPending}
                  aria-label="Sync customers with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncCustomers.isPending ? 'Syncing customers…' : 'Sync customers now'}
                </button>
                <button
                  type="button"
                  onClick={() => syncItems.mutate()}
                  disabled={syncItems.isPending}
                  aria-label="Sync items with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncItems.isPending ? 'Syncing items…' : 'Sync items now'}
                </button>
                <button
                  type="button"
                  onClick={() => syncInvoices.mutate()}
                  disabled={syncInvoices.isPending}
                  aria-label="Sync invoices with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncInvoices.isPending ? 'Syncing invoices…' : 'Sync invoices now'}
                </button>
                <button
                  type="button"
                  onClick={() => syncPayments.mutate()}
                  disabled={syncPayments.isPending}
                  aria-label="Sync payments with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncPayments.isPending ? 'Syncing payments…' : 'Sync payments now'}
                </button>
                <button
                  type="button"
                  onClick={() => syncCreditMemos.mutate()}
                  disabled={syncCreditMemos.isPending}
                  aria-label="Sync credit memos with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncCreditMemos.isPending ? 'Syncing credit memos…' : 'Sync credit memos now'}
                </button>
                <button
                  type="button"
                  onClick={() => syncRefunds.mutate()}
                  disabled={syncRefunds.isPending}
                  aria-label="Sync refunds with QuickBooks now"
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
                >
                  {syncRefunds.isPending ? 'Syncing refunds…' : 'Sync refunds now'}
                </button>
                <button
                  type="button"
                  onClick={() => check.mutate()}
                  disabled={check.isPending}
                  aria-label="Check QuickBooks connection"
                  className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {check.isPending ? 'Checking…' : 'Check connection'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  aria-label="Disconnect QuickBooks"
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
                >
                  Disconnect
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              Not connected{status ? ` (${status.environment})` : ''}.
            </p>
            {canConfigure ? (
              <button
                type="button"
                onClick={() => connect.mutate()}
                disabled={connect.isPending}
                aria-label="Connect to QuickBooks"
                className="mt-4 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {connect.isPending ? 'Redirecting…' : 'Connect to QuickBooks'}
              </button>
            ) : (
              <div className="mt-3">
                <ErrorNote role="status">
                  You don&apos;t have permission to connect QuickBooks — it requires Integration Configure access.
                </ErrorNote>
              </div>
            )}
          </>
        )}

        {(connect.error || disconnect.error || check.error || syncCustomers.error || syncItems.error || syncInvoices.error || syncPayments.error || syncCreditMemos.error || syncRefunds.error) && (
          <div className="mt-3">
            <ErrorNote>
              {apiErrorMessage(
                connect.error ?? disconnect.error ?? check.error ?? syncCustomers.error ?? syncItems.error ?? syncInvoices.error ?? syncPayments.error ?? syncCreditMemos.error ?? syncRefunds.error,
                'The QuickBooks request failed.',
              )}
            </ErrorNote>
          </div>
        )}
      </section>

      {status?.connected && <QuickBooksActivityList />}

      {confirming && (
        <DisconnectQuickBooksDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
