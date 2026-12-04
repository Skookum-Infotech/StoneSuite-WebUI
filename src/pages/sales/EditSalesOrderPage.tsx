import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShoppingCart, AlertCircle, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { salesOrderService } from '@/services/salesOrderService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useEditVersion } from '@/hooks/useEditVersion';
import { saveErrorMessage } from '@/lib/versionConflict';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { SalesOrderFormBody } from './components/SalesOrderFormBody';
import { shortageToastMessage, uncoveredShortages } from '@/lib/stockShortage';
import { SalesOrderStatusControl } from './components/SalesOrderStatusControl';
import type { CustomerRef } from './components/CustomerPicker';
import { shipSameAsBillFields } from '@/lib/shipToDefaults';
import {
  fromOrder, toCreatePayload, PAGE_TABS, BILL_TO_FIELDS, SHIP_TO_FIELDS, type PageTab,
  type SOLineItem, type SODrawing, SO_STATUS_CODES,
} from '@/lib/salesOrderForm';
import { firstInvalidPhoneLabel } from '@/lib/phoneValidation';
import { installDateError } from '@/lib/salesOrderSchedule';
import { PLANNER_QUERY_KEY } from '@/lib/plannerCalendar';
import { statusToastLabel } from '@/lib/statusToast';
import { InventoryItemReturnContext, useInventoryItemReturn } from '@/hooks/useInventoryItemReturn';
import { useScrollToError } from '@/hooks/useScrollToError';

// Stable references so the fallbacks don't create a new identity every render
// (which would defeat the totals useMemo below).
const EMPTY_ITEMS: SOLineItem[] = [];
const EMPTY_CUSTOM: Record<string, unknown> = {};

/** Unsaved edits carried across an "Add to Inventory" round trip. Status is
 *  excluded — a transition is saved the moment it's picked. */
interface SalesOrderEditDraft {
  editVersion?: number;
  activeTab: PageTab;
  drawings: SODrawing[];
  localData: Record<string, unknown> | null;
  localLineItems: SOLineItem[] | null;
  localCustomer: CustomerRef | null;
  localCustomFields: Record<string, unknown> | null;
}

export default function EditSalesOrderPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inventoryReturn = useInventoryItemReturn<SalesOrderEditDraft>();
  const restored = inventoryReturn.restored;

  const [activeTab, setActiveTab] = useState<PageTab>(restored?.activeTab ?? PAGE_TABS[0].key);
  const [drawings, setDrawings] = useState<SODrawing[]>(restored?.drawings ?? []);

  const [localData, setLocalData] = useState<Record<string, unknown> | null>(restored?.localData ?? null);
  const [localLineItems, setLocalLineItems] = useState<SOLineItem[] | null>(restored?.localLineItems ?? null);
  const [localCustomer, setLocalCustomer] = useState<CustomerRef | null>(restored?.localCustomer ?? null);
  const [localStatusCode, setLocalStatusCode] = useState<string | null>(null);
  const [localCustomFields, setLocalCustomFields] = useState<Record<string, unknown> | null>(restored?.localCustomFields ?? null);

  const { data: order, isLoading, error: loadError } = useQuery({
    queryKey: ['sales-order', id],
    queryFn: () => salesOrderService.getOrder(id),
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
    if (order?.salesOrderNumber) {
      setLabel(id, order.salesOrderNumber);
      return () => clearLabel(id);
    }
  }, [id, order?.salesOrderNumber, setLabel, clearLabel]);

  const mapped = useMemo(() => (order ? fromOrder(order) : null), [order]);
  const data = localData ?? mapped?.data ?? {};
  const lineItems = localLineItems ?? mapped?.lineItems ?? EMPTY_ITEMS;
  const customer = localCustomer ?? mapped?.customer ?? null;
  const statusCode = localStatusCode ?? order?.statusCode ?? '';
  const approvalStatus = order?.approvalStatus ?? 'none';
  const gated = order?.gated ?? false;
  // The loaded record's next-moves only describe the status it was loaded
  // at; right after a transition (until the refetch lands) fall back to the
  // static map for the new status rather than offer stale options.
  const nextStatusCodes = statusCode === order?.statusCode ? order?.nextStatusCodes : undefined;
  const customFieldValues = localCustomFields ?? mapped?.customFieldValues ?? EMPTY_CUSTOM;
  const editVersion = useEditVersion({
    version: order?.recordVersion,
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
    { data, lineItems, drawings, customer, customFieldValues },
    Boolean(mapped),
    inventoryReturn.isRestored,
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

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => salesOrderService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      setLocalStatusCode(updated.statusCode);
      editVersion.advance(updated.recordVersion);
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      toast.success(`Moved to ${statusToastLabel(SO_STATUS_CODES, updated.statusCode)}.`);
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
      // The date already saved on the order stays valid untouched, even once past.
      const badInstallDate = installDateError(data.scheduled_install_date, order?.scheduledInstallDate);
      if (badInstallDate) throw new Error(badInstallDate);
      return salesOrderService.updateOrder(id, { ...toCreatePayload(data, lineItems, customFieldValues), expectedVersion: editVersion.expectedVersion });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-order-schedule', id] });
      queryClient.invalidateQueries({ queryKey: [PLANNER_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      guard.markClean();
      // Short stock never stops the save: warn, and open the order so its
      // "items short" banner (with Order shortage items) is the next thing seen.
      const short = uncoveredShortages(saved.stockShortages ?? []);
      if (short.length > 0) {
        toast.warning(shortageToastMessage(saved.salesOrderNumber, 'saved', short));
        navigate(`/sales/sales_order/${id}`);
        return;
      }
      navigate('/sales/sales_order');
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(save.error ?? transition.error);

  if (isLoading) return <div className="p-6"><Spinner label="Loading sales order…" /></div>;
  if (loadError || !order)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(loadError, 'Failed to load sales order.')}</ErrorNote></div>;

  const saveError = save.error ?? transition.error;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form
        onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        className="flex flex-col flex-1 min-h-0"
      >
        <CrmPageHeader
          backLabel="Sales Orders"
          onBack={() => navigate('/sales/sales_order')}
          icon={ShoppingCart}
          title={order.salesOrderNumber || 'Sales Order'}
          subtitle={customer?.name ?? 'Edit sales order'}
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
              {saveErrorMessage(saveError, 'Failed to save sales order.')}
            </p>
          </div>
        )}

        <InventoryItemReturnContext.Provider
          value={inventoryReturn.provide(
            { editVersion: editVersion.editingVersion, activeTab, drawings, localData, localLineItems, localCustomer, localCustomFields },
            guard.markClean,
          )}
        >
          <SalesOrderFormBody
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            orderId={id}
            data={data}
            set={set}
            lineItems={lineItems}
            setLineItems={setLocalLineItems}
            drawings={drawings}
            setDrawings={setDrawings}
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
            statusControl={(
              <SalesOrderStatusControl
                order={{ statusCode, approvalStatus, gated, nextStatusCodes }}
                onChange={handleStatusChange}
                disabled={transition.isPending}
              />
            )}
          />
        </InventoryItemReturnContext.Provider>

        <FormActionBar
          onCancel={() => navigate('/sales/sales_order')}
          isPending={save.isPending}
        />
      </form>
    </div>
  );
}
