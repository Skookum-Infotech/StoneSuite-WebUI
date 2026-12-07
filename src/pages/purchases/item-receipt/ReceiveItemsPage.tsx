import { useState, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Inbox, AlertCircle, Loader2, PackageCheck, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { itemReceiptService } from '@/services/itemReceiptService';
import { purchaseOrderService } from '@/services/purchaseOrderService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useScrollToError } from '@/hooks/useScrollToError';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { useInventoryLookups } from '@/hooks/useInventoryLookups';
import { type EditableFilesPanelHandle } from '@/components/crm/CrmSubTabsPanel';
import { ItemReceiptFormBody } from './components/ItemReceiptFormBody';
import { OverReceiptDialog } from './components/OverReceiptDialog';
import { overReceiptDetails, type OverReceiptDetails } from '@/lib/itemReceiptErrors';
import { defaultWarehouseUuid, toNumericWarehouseId } from '@/lib/inventoryWarehouse';
import { INVENTORY_STOCK_QUERY_KEYS } from '@/lib/inventoryQueryKeys';
import {
  itemReceiptDefaults, toCreatePayload, validateReceiptLines, validateReceiptLineErrors, validateReceiptHeader,
  mergeReceiptLines, isPurchaseOrderReceivable, PAGE_TABS, type PageTab, type ItemReceiptDraftLine,
} from '@/lib/itemReceiptForm';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

// Saving a new receipt posts it: the backend creates and posts in one
// transaction, so there is no Pending receipt to come back to and post later.
// A delivery over the ordered quantity is refused with nothing saved; the
// over-receipt dialog then lets an approver confirm it with a reason, which
// re-sends the whole receipt.
export default function ReceiveItemsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const purchaseOrderId = searchParams.get('po') ?? '';
  const panelRef = useRef<EditableFilesPanelHandle>(null);

  const [activeTab, setActiveTab] = useState<PageTab>(PAGE_TABS[0].key);
  const [data, setData] = useState<Record<string, unknown>>(itemReceiptDefaults);
  const [lines, setLines] = useState<ItemReceiptDraftLine[] | null>(null);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, unknown>>({});
  const [overReceipt, setOverReceipt] = useState<OverReceiptDetails | null>(null);

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canApproveOverReceipt = !permissionsLoading && hasPermission('item_receipt', 'approve');

  const set = useCallback((key: string, value: unknown) => setData((d) => ({ ...d, [key]: value })), []);
  const setCustomField = useCallback(
    (key: string, value: unknown) => setCustomFieldValues((v) => ({ ...v, [key]: value })),
    [],
  );

  const { data: po, isLoading, error: loadError } = useQuery({
    queryKey: ['purchase-order', purchaseOrderId],
    queryFn: () => purchaseOrderService.getPurchaseOrder(purchaseOrderId),
    enabled: Boolean(purchaseOrderId),
  });

  // The slabs the order put on order and that have not arrived: the checklist's rows.
  const { data: onOrderSlabs, isLoading: onOrderLoading } = useQuery({
    queryKey: ['po-on-order-slabs', purchaseOrderId],
    queryFn: () => itemReceiptService.onOrderSlabs(purchaseOrderId),
    enabled: Boolean(purchaseOrderId),
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  const { lookups: inventoryLookups } = useInventoryLookups();
  const warehouses = inventoryLookups?.warehouses;
  // The picker opens on the tenant's default warehouse; choosing another
  // overrides it. It is mandatory, so it can't be left empty.
  const receiptData = useMemo(
    () => (data.warehouse_id ? data : { ...data, warehouse_id: defaultWarehouseUuid(warehouses ?? []) }),
    [data, warehouses],
  );

  const activeLines = useMemo(
    () => lines ?? (po ? mergeReceiptLines(po.items, [], onOrderSlabs ?? []) : []),
    [lines, po, onOrderSlabs],
  );
  const validationErrors = [...validateReceiptHeader(receiptData), ...validateReceiptLines(activeLines)];
  const lineErrors = useMemo(() => validateReceiptLineErrors(activeLines), [activeLines]);

  // Baseline once the PO and the warehouse lookups have loaded — the received-
  // quantity lines and the default warehouse are seeded from them, so an earlier
  // baseline would flag those defaults as user edits.
  const guard = useUnsavedChangesGuard(
    { data: receiptData, activeLines, customFieldValues },
    Boolean(po) && !onOrderLoading && Boolean(inventoryLookups),
  );

  const createKey = useIdempotencyKey();
  const { mutate: save, isPending, error: saveError } = useMutation({
    mutationFn: (overReceiptReason?: string) => {
      if (validationErrors.length > 0) throw new Error(validationErrors[0]);
      const payload = toCreatePayload(purchaseOrderId, receiptData, activeLines, customFieldValues, {
        post: true, overReceiptReason,
        warehouseId: toNumericWarehouseId(warehouses ?? [], String(receiptData.warehouse_id)),
      });
      // A retry of an unchanged form reuses the key, so the server returns the
      // record the first attempt made instead of creating a second one.
      return itemReceiptService.createItemReceipt(payload, createKey.keyFor(JSON.stringify(payload)));
    },
    onError: (err) => setOverReceipt(overReceiptDetails(err)),
    onSuccess: async (ir) => {
      createKey.reset();
      setOverReceipt(null);
      queryClient.invalidateQueries({ queryKey: ['item-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-order-receipts', purchaseOrderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-order', purchaseOrderId] });
      queryClient.invalidateQueries({ queryKey: ['slab-sequence', purchaseOrderId] });
      queryClient.invalidateQueries({ queryKey: ['po-on-order-slabs', purchaseOrderId] });
      // Posting adds any slabs to Inventory and moves stock.
      for (const queryKey of INVENTORY_STOCK_QUERY_KEYS) queryClient.invalidateQueries({ queryKey });
      if (panelRef.current?.hasStagedFiles()) {
        try { await panelRef.current.uploadStagedTo(ir.id); } catch { /* non-fatal */ }
      }
      guard.markClean();
      toast.success(`Item receipt ${ir.itemReceiptNumber} posted.`);
      navigate(`/purchases/item_receipt/${ir.id}`);
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(saveError);

  if (!purchaseOrderId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <Inbox className="size-8 text-stone-400" aria-hidden="true" />
        <p className="text-sm font-semibold text-stone-700">Choose a purchase order to receive against.</p>
        <button
          type="button"
          onClick={() => navigate('/purchases/item_receipt')}
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          Back to Item Receipts
        </button>
      </div>
    );
  }

  if (isLoading || onOrderLoading) return <div className="p-6"><Spinner label="Loading purchase order…" /></div>;
  if (loadError || !po)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(loadError, 'Failed to load purchase order.')}</ErrorNote></div>;

  if (!isPurchaseOrderReceivable(po)) {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
        <CrmPageHeader
          backLabel="Item Receipts"
          onBack={() => navigate('/purchases/item_receipt')}
          icon={Inbox}
          title="New Item Receipt"
          subtitle={po.vendor.name}
        />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-sm font-semibold text-stone-700">
            {po.purchaseOrderNumber} is {po.status} and cannot be received against.
          </p>
          <p className="text-xs text-stone-500">Only Sent or Partially Received purchase orders can accept a receipt.</p>
          <button
            type="button"
            onClick={() => navigate(`/purchases/purchase_order/${po.id}`)}
            className="mt-2 rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 transition-colors"
          >
            View purchase order
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form onSubmit={(e) => { e.preventDefault(); save(undefined); }} className="flex flex-col flex-1 min-h-0">
        <CrmPageHeader
          backLabel="Item Receipts"
          onBack={() => navigate('/purchases/item_receipt')}
          icon={Inbox}
          title="New Item Receipt"
          subtitle={`Against ${po.purchaseOrderNumber} · Saving posts the receipt and moves stock; ticked slabs become available in Inventory. Fields marked * are required.`}
          actions={(
            <button type="submit" disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {isPending ? <Loader2 className="size-3 animate-spin" /> : <PackageCheck className="size-3" />}
              {isPending ? 'Posting…' : 'Save & Post Receipt'}
            </button>
          )}
        />

        {saveError && !overReceipt && (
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
              {apiErrorMessage(saveError, 'Failed to save and post item receipt.')}
            </p>
          </div>
        )}

        <ItemReceiptFormBody
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          data={receiptData}
          set={set}
          lines={activeLines}
          setLines={setLines}
          lineErrors={lineErrors}
          sourcePurchaseOrder={{ id: po.id, number: po.purchaseOrderNumber, vendorName: po.vendor.name }}
          customFieldValues={customFieldValues}
          setCustomField={setCustomField}
          lookups={lookups}
          filesPanelRef={panelRef}
        />

        <FormActionBar
          onCancel={() => navigate('/purchases/item_receipt')}
          isPending={isPending}
          submitLabel="Save & Post Receipt"
        />
      </form>

      {overReceipt && (
        <OverReceiptDialog
          lines={overReceipt.lines}
          canApprove={canApproveOverReceipt}
          isPending={isPending}
          onConfirm={(reason) => save(reason)}
          onClose={() => setOverReceipt(null)}
        />
      )}
    </div>
  );
}
