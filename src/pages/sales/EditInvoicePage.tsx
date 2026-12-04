import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Receipt, AlertCircle, Loader2, Save, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { invoiceService } from '@/services/invoiceService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useEditVersion } from '@/hooks/useEditVersion';
import { saveErrorMessage } from '@/lib/versionConflict';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { InvoiceFormBody } from './components/InvoiceFormBody';
import { InvoiceStatusControl } from './components/InvoiceStatusControl';
import type { CustomerRef } from './components/CustomerPicker';
import { shipSameAsBillFields } from '@/lib/shipToDefaults';
import {
  fromInvoice, toCreatePayload, PAGE_TABS, BILL_TO_FIELDS, SHIP_TO_FIELDS, type PageTab,
  type InvoiceLineItem, INVOICE_TERMINAL_STATUSES, INVOICE_STATUS_CODES,
} from '@/lib/invoiceForm';
import { firstInvalidPhoneLabel } from '@/lib/phoneValidation';
import { statusToastLabel } from '@/lib/statusToast';
import { InventoryItemReturnContext, useInventoryItemReturn } from '@/hooks/useInventoryItemReturn';
import { useScrollToError } from '@/hooks/useScrollToError';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';

// Stable reference so `lineItems`'s fallback doesn't create a new array
// identity every render (which would defeat the totals useMemo below).
const EMPTY_ITEMS: InvoiceLineItem[] = [];

/** Unsaved edits carried across an "Add to Inventory" round trip. Status is
 *  excluded — a transition is saved the moment it's picked. */
interface InvoiceEditDraft {
  editVersion?: number;
  activeTab: PageTab;
  localData: Record<string, unknown> | null;
  localLineItems: InvoiceLineItem[] | null;
  localCustomer: CustomerRef | null;
  localCustomFields: Record<string, unknown> | null;
}

export default function EditInvoicePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inventoryReturn = useInventoryItemReturn<InvoiceEditDraft>();
  const restored = inventoryReturn.restored;

  const [activeTab, setActiveTab] = useState<PageTab>(restored?.activeTab ?? PAGE_TABS[0].key);

  const [localData, setLocalData] = useState<Record<string, unknown> | null>(restored?.localData ?? null);
  const [localLineItems, setLocalLineItems] = useState<InvoiceLineItem[] | null>(restored?.localLineItems ?? null);
  const [localCustomer, setLocalCustomer] = useState<CustomerRef | null>(restored?.localCustomer ?? null);
  const [localStatusCode, setLocalStatusCode] = useState<string | null>(null);
  const [localCustomFields, setLocalCustomFields] = useState<Record<string, unknown> | null>(restored?.localCustomFields ?? null);

  const { data: invoice, isLoading, error: loadError } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => invoiceService.getInvoice(id),
    enabled: Boolean(id),
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (invoice?.invoiceNumber) {
      setLabel(id, invoice.invoiceNumber);
      return () => clearLabel(id);
    }
  }, [id, invoice?.invoiceNumber, setLabel, clearLabel]);

  const mapped = useMemo(() => (invoice ? fromInvoice(invoice) : null), [invoice]);
  const data = localData ?? mapped?.data ?? {};
  const lineItems = localLineItems ?? mapped?.lineItems ?? EMPTY_ITEMS;
  const customer = localCustomer ?? mapped?.customer ?? null;
  const statusCode = localStatusCode ?? invoice?.statusCode ?? '';
  const approvalStatus = invoice?.approvalStatus ?? 'none';
  const gated = invoice?.gated ?? false;
  // The loaded record's next-moves only describe the status it was loaded
  // at; right after a transition (until the refetch lands) fall back to the
  // static map for the new status rather than offer stale options.
  const nextStatusCodes = statusCode === invoice?.statusCode ? invoice?.nextStatusCodes : undefined;
  const isTerminal = INVOICE_TERMINAL_STATUSES.has(statusCode);
  const customFieldValues = localCustomFields ?? mapped?.customFieldValues ?? {};
  const editVersion = useEditVersion({
    version: invoice?.recordVersion,
    isEditing: [localData, localLineItems, localCustomer, localCustomFields].some((value) => value !== null),
    restoredVersion: restored?.editVersion,
  });

  const set = useCallback(
    (key: string, value: unknown) => setLocalData((prev) => {
      const current = prev ?? mapped?.data ?? {};
      if (key === 'ship_same_as_bill' && value === true) {
        return { ...current, ...shipSameAsBillFields(current, customer?.name), [key]: value };
      }
      return { ...current, [key]: value };
    }),
    [mapped, customer],
  );
  const setCustomField = useCallback(
    (key: string, value: unknown) =>
      setLocalCustomFields((prev) => ({ ...(prev ?? mapped?.customFieldValues ?? {}), [key]: value })),
    [mapped],
  );

  // Status changes are saved by their own transition mutation the moment they are
  // picked, so they are excluded from the snapshot — only unsaved form edits count.
  const guard = useUnsavedChangesGuard(
    { data, lineItems, customer, customFieldValues },
    Boolean(mapped),
    inventoryReturn.isRestored,
  );

  const headerTaxPercent = parseFloat(String(data.sales_tax_pct ?? '')) || 0;

  const { subtotal, discountAmt, taxTotal, total } = useMemo(() => {
    const subtotal = lineItems.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
    const discountAmt = lineItems.reduce((s, r) => {
      const base = (parseFloat(r.quantity) || 0) * (parseFloat(r.unitPrice) || 0);
      return s + base * ((parseFloat(r.discount) || 0) / 100);
    }, 0);
    const taxTotal = subtotal * (headerTaxPercent / 100);
    return { subtotal, discountAmt, taxTotal, total: subtotal - discountAmt + taxTotal };
  }, [lineItems, headerTaxPercent]);

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => invoiceService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      setLocalStatusCode(updated.statusCode);
      editVersion.advance(updated.recordVersion);
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success(`Moved to ${statusToastLabel(INVOICE_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  const handleStatusChange = useCallback(
    (toCode: string) => {
      if (toCode !== statusCode) {
        setLocalStatusCode(toCode);
        transition.mutate(toCode);
      }
    },
    // transition.mutate is a stable reference from TanStack Query
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusCode, transition.mutate],
  );

  const save = useMutation({
    mutationFn: () => {
      const badPhone = firstInvalidPhoneLabel([...BILL_TO_FIELDS, ...SHIP_TO_FIELDS], data);
      if (badPhone) throw new Error(`Enter a valid phone number for ${badPhone}.`);
      return invoiceService.updateInvoice(id, { ...toCreatePayload(data, lineItems, customFieldValues), expectedVersion: editVersion.expectedVersion });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      guard.markClean();
      navigate(`/sales/invoice/${id}`);
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(save.error ?? transition.error);

  if (isLoading) return <div className="p-6"><Spinner label="Loading invoice…" /></div>;
  if (loadError || !invoice)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(loadError, 'Failed to load invoice.')}</ErrorNote></div>;

  const saveError = save.error ?? transition.error;

  if (isTerminal) {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
        <CrmPageHeader
          backLabel="Invoices"
          onBack={() => navigate(`/sales/invoice/${id}`)}
          icon={Receipt}
          title={invoice.invoiceNumber || 'Invoice'}
          subtitle={invoice.customer.name}
        />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <Lock className="size-8 text-stone-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-stone-700">
            This invoice is {invoice.status} and can no longer be edited.
          </p>
          <p className="text-xs text-stone-500">{invoice.status} invoices are locked server-side.</p>
          <button
            type="button"
            onClick={() => navigate(`/sales/invoice/${id}`)}
            className="mt-2 rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 transition-colors"
          >
            Back to invoice
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form
        onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        className="flex flex-col flex-1 min-h-0"
      >
        <CrmPageHeader
          backLabel="Invoices"
          onBack={() => navigate('/sales/invoice')}
          icon={Receipt}
          title={invoice.invoiceNumber || 'Invoice'}
          subtitle={customer?.name ?? 'Edit invoice'}
          actions={(
            <button type="submit" disabled={save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {save.isPending ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
              {save.isPending ? 'Saving…' : 'Save Changes'}
            </button>
          )}
        />

        {saveError && (
          <div
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="shrink-0 flex items-start gap-3 border-b border-red-200 bg-red-50 px-5 py-2.5 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-inset"
          >
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100">
              <AlertCircle className="size-3 text-red-600" />
            </span>
            <p className="text-xs text-red-700">
              <span className="font-bold">Error: </span>
              {saveErrorMessage(saveError, 'Failed to save invoice.')}
            </p>
          </div>
        )}

        <InventoryItemReturnContext.Provider
          value={inventoryReturn.provide({ editVersion: editVersion.editingVersion, activeTab, localData, localLineItems, localCustomer, localCustomFields }, guard.markClean)}
        >
          <InvoiceFormBody
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            invoiceId={id}
            data={data}
            set={set}
            lineItems={lineItems}
            setLineItems={setLocalLineItems}
            customer={customer}
            setCustomer={setLocalCustomer}
            customerLocked
            customFieldValues={customFieldValues}
            setCustomField={setCustomField}
            lookups={lookups}
            subtotal={subtotal}
            discountAmt={discountAmt}
            taxTotal={taxTotal}
            total={total}
            amountPaid={invoice.amountPaid}
            statusControl={(
              <InvoiceStatusControl
                invoice={{ statusCode, approvalStatus, gated, nextStatusCodes }}
                onChange={handleStatusChange}
                disabled={transition.isPending}
              />
            )}
          />
        </InventoryItemReturnContext.Provider>

        <FormActionBar
          onCancel={() => navigate(`/sales/invoice/${id}`)}
          isPending={save.isPending}
        />
      </form>
    </div>
  );
}
