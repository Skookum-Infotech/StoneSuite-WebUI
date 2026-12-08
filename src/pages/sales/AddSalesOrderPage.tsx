import { useState, useMemo, useRef, useCallback, useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { ShoppingCart, AlertCircle, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { salesOrderService } from '@/services/salesOrderService';
import { lookupService } from '@/services/lookupService';
import { attachmentService } from '@/services/attachmentService';
import { apiErrorMessage } from '@/api/tenantClient';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { type EditableFilesPanelHandle } from '@/components/crm/CrmSubTabsPanel';
import { type CustomerRef } from './components/CustomerPicker';
import { mergeCustomerDefaults } from '@/lib/customerDefaults';
import { shipSameAsBillFields } from '@/lib/shipToDefaults';
import { defaultCountryId, defaultCurrencyId } from '@/lib/lookupDefaults';
import { statusToastLabel } from '@/lib/statusToast';
import { InventoryItemReturnContext, useInventoryItemReturn } from '@/hooks/useInventoryItemReturn';
import { useRecordCreateReturn } from '@/hooks/useRecordCreateReturn';
import { useScrollToError } from '@/hooks/useScrollToError';
import { SalesOrderFormBody } from './components/SalesOrderFormBody';
import { DocumentReviewShell } from '@/components/tenant/documentReview/DocumentReviewShell';
import { SALES_ORDER_REVIEW_FIELDS } from '@/lib/reviewFieldConfigs';
import { ReviewDialogs } from '@/components/tenant/documentReview/ReviewDialogs';
import { ReviewFooter } from '@/components/tenant/documentReview/ReviewFooter';
import { DocumentFailedNotice } from '@/components/tenant/documentReview/DocumentFailedNotice';
import { DocumentUsedNotice } from '@/components/tenant/documentReview/DocumentUsedNotice';
import { useSalesOrderReviewMode, type ReviewPatch } from '@/hooks/useSalesOrderReviewMode';
import { shortageToastMessage, uncoveredShortages } from '@/lib/stockShortage';
import {
  soDefaults, toCreatePayload, PAGE_TABS, SO_STATUS_CODES, BILL_TO_FIELDS, SHIP_TO_FIELDS, type PageTab,
  type SOLineItem, type SODrawing,
} from '@/lib/salesOrderForm';
import { firstInvalidPhoneLabel } from '@/lib/phoneValidation';
import { installDateError } from '@/lib/salesOrderSchedule';
import { PLANNER_QUERY_KEY } from '@/lib/plannerCalendar';
import { CopySeedGate } from '@/components/tenant/CopySeedGate';
import { fromOrderForCopy } from '@/lib/salesOrderCopy';
import { copySubtitle } from '@/lib/recordCopy';
import type { SalesOrder } from '@/types/salesOrder';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

/** Unsaved form state carried across an "Add to Inventory" round trip. */
interface SalesOrderDraft {
  activeTab: PageTab;
  data: Record<string, unknown>;
  lineItems: SOLineItem[];
  drawings: SODrawing[];
  customer: CustomerRef | null;
  customFieldValues: Record<string, unknown>;
}

/** `?copyFrom=<id>` opens the form pre-filled from that order (see CopySeedGate). */
export default function AddSalesOrderPage() {
  return (
    <CopySeedGate queryKey="sales-order" load={(id) => salesOrderService.getOrder(id)}>
      {(source) => <AddSalesOrderForm source={source} />}
    </CopySeedGate>
  );
}

function AddSalesOrderForm({ source }: { source?: SalesOrder }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const panelRef = useRef<EditableFilesPanelHandle>(null);
  const inventoryReturn = useInventoryItemReturn<SalesOrderDraft>();
  const customerReturn = useRecordCreateReturn<SalesOrderDraft, CustomerRef>(
    'customer', '/crm/customer/new', { resource: 'customer', action: 'create' },
  );
  const restored = inventoryReturn.restored ?? customerReturn.restored;
  const seed = useMemo(() => (source ? fromOrderForCopy(source) : null), [source]);

  const [activeTab, setActiveTab] = useState<PageTab>(restored?.activeTab ?? PAGE_TABS[0].key);
  const [data, setData] = useState<Record<string, unknown>>(() => restored?.data ?? seed?.data ?? soDefaults());
  const [lineItems, setLineItems] = useState<SOLineItem[]>(restored?.lineItems ?? seed?.lineItems ?? []);
  const [drawings, setDrawings] = useState<SODrawing[]>(restored?.drawings ?? []);
  const [customer, setCustomer] = useState<CustomerRef | null>(restored?.customer ?? seed?.customer ?? null);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, unknown>>(
    restored?.customFieldValues ?? seed?.customFieldValues ?? {},
  );

  const set = useCallback((key: string, value: unknown) => {
    setData((d) => {
      if (key === 'ship_same_as_bill' && value === true) {
        return { ...d, ...shipSameAsBillFields(d, customer?.name), [key]: value };
      }
      return { ...d, [key]: value };
    });
  }, [customer]);
  const setCustomField = useCallback(
    (key: string, value: unknown) => setCustomFieldValues((v) => ({ ...v, [key]: value })),
    [],
  );

  const handleCustomerChange = useCallback((next: CustomerRef | null) => {
    setCustomer(next);
    if (next) setData((d) => mergeCustomerDefaults(d, next, { shipTo: true }));
  }, []);

  // Applies the customer created via the round trip exactly as if it had
  // been picked from the list — same Bill To/currency/tax defaulting.
  useEffect(() => {
    if (customerReturn.createdRef) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      handleCustomerChange(customerReturn.createdRef);
      customerReturn.consumeCreated();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerReturn.createdRef]);

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  // New orders default to United States / USD once the lookups load — derived
  // rather than copied into state, so it never clobbers a value the user (or
  // a picked customer's defaults) already set, and the guard below still
  // tracks only actual edits to `data`.
  const formData = useMemo(() => {
    if (!lookups) return data;
    return {
      ...data,
      bill_country: data.bill_country || defaultCountryId(lookups.countries),
      ship_country: data.ship_country || defaultCountryId(lookups.countries),
      currency_id: data.currency_id || defaultCurrencyId(lookups.currencies),
    };
  }, [data, lookups]);

  // "Create from document" review mode (?fromDocument=<id>) — inert otherwise.
  const applyReviewForm = useCallback((next: ReviewPatch) => {
    if (next.data) setData(next.data);
    if (next.lineItems) setLineItems(next.lineItems);
    if (next.customer !== undefined) setCustomer(next.customer);
    if (next.customFieldValues) setCustomFieldValues(next.customFieldValues);
  }, []);
  const geo = useMemo(() => (lookups ? { countries: lookups.countries, states: lookups.states } : undefined), [lookups]);
  const review = useSalesOrderReviewMode({
    form: { data, lineItems, customer, customFieldValues },
    apply: applyReviewForm,
    onCustomerChange: handleCustomerChange,
    geo,
  });

  // A document-prefilled form is unsaved work from the start, so leaving prompts
  // — except for a document that was already used or couldn't be read, which
  // shows no form at all. A copy is unsaved work from the start too.
  const documentUsed = review.active && review.phase === 'used';
  const documentFailed = review.active && review.phase === 'failed';
  const guard = useUnsavedChangesGuard(
    { data, lineItems, drawings, customer, customFieldValues },
    !review.active || review.hydrated,
    inventoryReturn.isRestored || customerReturn.isRestored || Boolean(seed)
      || (review.active && !documentUsed && !documentFailed),
  );

  const { subtotal, discountAmt, taxTotal, total } = useMemo(() => {
    const subtotal = lineItems.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
    const discountAmt = lineItems.reduce((s, r) => {
      const base = (parseFloat(r.quantity) || 0) * (parseFloat(r.unitPrice) || 0);
      return s + base * ((parseFloat(r.discount) || 0) / 100);
    }, 0);
    const taxTotal = lineItems.reduce((s, r) => s + (parseFloat(r.total) || 0) - (parseFloat(r.amount) || 0), 0);
    return { subtotal, discountAmt, taxTotal, total: subtotal - discountAmt + taxTotal };
  }, [lineItems]);

  // Shared by both return-trip hooks — either one may stash and restore it.
  const draft: SalesOrderDraft = { activeTab, data, lineItems, drawings, customer, customFieldValues };
  const { startCreate: startCreateCustomer } = customerReturn.provide(draft, guard.markClean);

  const createKey = useIdempotencyKey();
  const { mutate: save, isPending, error: saveError } = useMutation({
    mutationFn: (opts?: { allowDuplicate?: boolean }) => {
      if (!customer) throw new Error('A billing customer is required.');
      const badPhone = firstInvalidPhoneLabel([...BILL_TO_FIELDS, ...SHIP_TO_FIELDS], formData);
      if (badPhone) throw new Error(`Enter a valid phone number for ${badPhone}.`);
      const badInstallDate = installDateError(formData.scheduled_install_date);
      if (badInstallDate) throw new Error(badInstallDate);
      const payload = {
        ...toCreatePayload({ ...formData, customer_uuid: customer.id }, lineItems, customFieldValues),
        ...review.payloadExtras(Boolean(opts?.allowDuplicate)),
      };
      // A retry of an unchanged form reuses the key, so the server returns the
      // record the first attempt made instead of creating a second one.
      return salesOrderService.createOrder(payload, createKey.keyFor(JSON.stringify(payload)));
    },
    onError: (err) => { review.handleSaveError(err, () => save({ allowDuplicate: true })); },
    onSuccess: async (order) => {
      createKey.reset();
      const panel = panelRef.current;
      const hadStagedFiles = panel?.hasStagedFiles() ?? false;
      if (panel && hadStagedFiles) {
        try { await panel.uploadStagedTo(order.id); } catch { /* non-fatal */ }
      }

      // An order created with files attached is submitted straight away rather
      // than left in Draft (one created without any stays in Draft; a file is
      // not required to submit it from the status pill later).
      // uploadStagedTo() never rejects even on a failed upload, so re-check
      // via the attachments list rather than trusting that promise resolving.
      let autoSubmitted = false;
      if (hadStagedFiles) {
        try {
          const attachments = await attachmentService.listAttachments(order.id);
          if (attachments.length > 0) {
            // Label the actual resulting status, not the requested 'PAPV' --
            // a move onto an unconfigured approval gate auto-skips
            // server-side (salesorder/store_transition.go), landing on
            // Approved instead.
            const submitted = await salesOrderService.transition(order.id, 'PAPV');
            toast.success(`Moved to ${statusToastLabel(SO_STATUS_CODES, submitted.statusCode)}.`);
            autoSubmitted = true;
          }
        } catch { /* non-fatal — order was created; it just stays in Draft */ }
      }
      // Short stock never stops the save: warn, and open the order so its
      // "items short" banner (with Order shortage items) is the next thing seen.
      const short = uncoveredShortages(order.stockShortages ?? []);
      if (short.length > 0) toast.warning(shortageToastMessage(order.salesOrderNumber, 'created', short));
      if (review.active) await review.afterCreate(order);
      else if (!autoSubmitted && short.length === 0) toast.success('Sales order created.');

      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      // A new order plans a schedule, which the Activity Planner lists.
      queryClient.invalidateQueries({ queryKey: [PLANNER_QUERY_KEY] });
      guard.markClean();
      navigate(short.length > 0 ? `/sales/sales_order/${order.id}` : '/sales/sales_order');
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(saveError);
  const withReviewShell = (body: ReactNode) => (
    review.active ? <DocumentReviewShell review={review} fields={SALES_ORDER_REVIEW_FIELDS}>{body}</DocumentReviewShell> : body
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50 dark:bg-stone-950">
      <UnsavedChangesPrompt guard={guard} />
      <form onSubmit={(e) => { e.preventDefault(); if (review.blockedReason) review.focusFirstPending(); else save({}); }} className="flex flex-col flex-1 min-h-0">
        <CrmPageHeader
          backLabel="Sales Orders"
          onBack={() => navigate('/sales/sales_order')}
          icon={ShoppingCart}
          title={review.active ? 'New Sales Order from Document' : 'New Sales Order'}
          subtitle={source ? copySubtitle(source.salesOrderNumber) : 'Fields marked * are required.'}
          actions={review.active ? undefined : (
            <button type="submit" disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {isPending ? <Loader2 className="size-3 motion-safe:animate-spin" aria-hidden="true" /> : <Save className="size-3" />}
              {isPending ? 'Saving…' : 'Save Order'}
            </button>
          )}
        />

        {saveError && !review.duplicate && (
          <div
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="shrink-0 flex items-start gap-3 border-b border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-5 py-2.5 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-inset"
          >
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-500/20">
              <AlertCircle className="size-3 text-red-600 dark:text-red-400" />
            </span>
            <p className="text-xs text-red-700 dark:text-red-300">
              <span className="font-bold">Error: </span>
              {apiErrorMessage(saveError, 'Failed to save sales order.')}
            </p>
          </div>
        )}

        {documentUsed ? (
          <DocumentUsedNotice fileName={review.fileName} usedRecordUuid={review.banner.usedRecordUuid} docType="sales_order" />
        ) : documentFailed ? (
          <DocumentFailedNotice fileName={review.fileName} reason={review.banner.failureMessage} docType="sales_order" />
        ) : (<>
        <InventoryItemReturnContext.Provider value={inventoryReturn.provide(draft, guard.markClean)}>
          {withReviewShell(
          <SalesOrderFormBody
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            data={formData}
            set={set}
            lineItems={lineItems}
            setLineItems={setLineItems}
            drawings={drawings}
            setDrawings={setDrawings}
            customer={customer}
            setCustomer={review.active ? review.pickCustomer : handleCustomerChange}
            onCreateCustomer={startCreateCustomer}
            customFieldValues={customFieldValues}
            setCustomField={setCustomField}
            lookups={lookups}
            subtotal={subtotal}
            discountAmt={discountAmt}
            taxTotal={taxTotal}
            total={total}
            filesPanelRef={panelRef}
          />,
          )}
        </InventoryItemReturnContext.Provider>

        {review.active ? (
          <>
            <ReviewFooter reason={review.blockedReason} isPending={isPending} onDiscard={review.requestDiscard} />
            <ReviewDialogs review={review} onCreateAnyway={() => save({ allowDuplicate: true })} markClean={guard.markClean} />
          </>
        ) : (
          <FormActionBar
            onCancel={() => navigate('/sales/sales_order')}
            isPending={isPending}
            submitLabel="Save Order"
          />
        )}
        </>)}
      </form>
    </div>
  );
}
