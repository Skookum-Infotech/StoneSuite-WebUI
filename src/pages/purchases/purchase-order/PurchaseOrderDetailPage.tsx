import { useState, useEffect } from 'react';
import { AddressGeoLine } from '@/components/tenant/AddressGeoLine';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Package, Upload, Pencil, FileDown, Loader2 } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { purchaseOrderService } from '@/services/purchaseOrderService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { RecordCommunicationTab } from '@/components/tenant/RecordCommunicationTab';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { unitLabel } from '@/lib/unitLabels';
import { LineSizeViewCells } from '@/components/inventory/LineSizeCells';
import { KitLineRows } from '@/components/inventory/KitLineRows';
import { INVENTORY_STOCK_QUERY_KEYS } from '@/lib/inventoryQueryKeys';
import { PDF_THICKNESS_HEAD, SALES_SIZE_COLS, anyThickness, thicknessPdfCell } from '@/lib/lineThickness';
import { PDF_DIMENSION_HEAD, anyDimensions, dimensionCells } from '@/lib/lineDimensions';
import { slabProgressText } from '@/lib/itemReceiptSlabs';
import {
  PO_STATUS_COLORS, PO_STATUS_CODES, PO_DELETABLE_STATUSES, PO_DROPDOWN_HIDDEN_CODES, PO_RESENDABLE_STATUSES,
  poBillableLines, poDropdownOverrideTransitions,
} from '@/lib/purchaseOrderForm';
import { statusToastLabel } from '@/lib/statusToast';
import { isPurchaseOrderReceivable } from '@/lib/itemReceiptForm';
import { PurchaseOrderAuditTab } from './components/PurchaseOrderAuditTab';
import { PurchaseOrderReceiptsTab } from './components/PurchaseOrderReceiptsTab';
import { LineReceivingProgress } from './components/LineReceivingProgress';
import { DeletePurchaseOrderDialog } from './components/DeletePurchaseOrderDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { DocumentSendHistory } from '@/components/tenant/DocumentSendHistory';
import { SendToCustomerDialog } from '@/components/tenant/SendToCustomerDialog';
import { documentSendsKey } from '@/lib/documentSends';
import { PurchaseOrderStatusControl } from './components/PurchaseOrderStatusControl';
import { PurchaseOrderHeaderActions } from './components/PurchaseOrderHeaderActions';
import { ConvertToBillDialog } from './components/ConvertToBillDialog';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SalesDetailSidebar } from '@/pages/sales/components/SalesDetailSidebar';
import { formatDateValue } from '@/lib/dateUtils';
import { useInitialTab } from '@/hooks/useInitialTab';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'items', label: 'Items' },
  { key: 'receipts', label: 'Receipts' },
  { key: 'communication', label: 'Communication' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;

// Poll the primary record so status/approval changes made by another user or
// tab show up without a manual reload — same cadence as NotificationBell's
// unread poll.
const DETAIL_POLL_MS = 60_000;
/** Columns in the Items table — a kit heading and the empty row span them all. */
const PO_ITEM_COLUMNS = 15;
type Tab = (typeof TABS)[number]['key'];

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

export default function PurchaseOrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>(useInitialTab<Tab>('overview'));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();
  const [convertOpen, setConvertOpen] = useState(false);
  const [resendOpen, setResendOpen] = useState(false);

  const { hasPermission, isSuperAdmin, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('purchase_order', 'update');
  const canDelete = permissionsLoading || hasPermission('purchase_order', 'delete');
  const canCopy = permissionsLoading || hasPermission('purchase_order', 'create');
  // A new receipt is saved and posted in one step, so it takes both grants.
  const canReceive = permissionsLoading
    || (hasPermission('item_receipt', 'create') && hasPermission('item_receipt', 'transition'));
  const canTransition = permissionsLoading || hasPermission('purchase_order', 'transition');
  const canConvertToBill = permissionsLoading || hasPermission('vendor_bill', 'create');

  const { data: po, isLoading, error } = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => purchaseOrderService.getPurchaseOrder(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (po?.purchaseOrderNumber) {
      setLabel(id, po.purchaseOrderNumber);
      return () => clearLabel(id);
    }
  }, [id, po?.purchaseOrderNumber, setLabel, clearLabel]);

  const transition = useMutation({
    mutationFn: (vars: { toStatusCode: string; force?: boolean }) =>
      vars.force
        ? purchaseOrderService.transition(id, vars.toStatusCode, { force: true })
        : purchaseOrderService.transition(id, vars.toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['purchase-order', id], updated);
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      // Sending puts the order's slabs on order in Inventory, and cancelling or
      // closing it takes the ones that never arrived back off.
      for (const queryKey of INVENTORY_STOCK_QUERY_KEYS) queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ['po-on-order-slabs', id] });
      // A move to Sent emails the vendor, which adds to the email history.
      queryClient.invalidateQueries({ queryKey: documentSendsKey(id) });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // purchaseorder/store_transition.go), so the two can differ.
      const label = statusToastLabel(PO_STATUS_CODES, updated.statusCode);
      // A move to Sent also emails the vendor server-side; report that outcome
      // so a status change with a failed email is never mistaken for a full send.
      if (updated.emailSent === true) toast.success(`Moved to ${label} and emailed to the vendor.`);
      else if (updated.emailSent === false) toast.warning(`Moved to ${label}, but the vendor email failed: ${updated.emailError ?? 'unknown error'}`);
      else toast.success(`Moved to ${label}.`);
    },
  });

  const approve = useMutation({
    mutationFn: () => purchaseOrderService.approve(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['purchase-order', id], updated);
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
    queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading purchase order…" /></div>;
  if (!po)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load purchase order.')}</ErrorNote></div>;

  const color = PO_STATUS_COLORS[po.statusCode] ?? '#a8a29e';
  const canDeleteHere = canDelete && PO_DELETABLE_STATUSES.has(po.statusCode);
  // Only a super admin gets the status dropdown (the backend refuses any manual
  // move but PAPV/SENT to anyone else); everyone else moves an order with the
  // header buttons. Submit for Approval is a header button only; Send to
  // Vendor is both — the header button is the normal, email-gated move, the
  // dropdown an admin-only override onto Sent regardless (PO_DROPDOWN_HIDDEN_
  // CODES). Terminal statuses (CLSD/CANC) have no legal transitions; when
  // nothing is left to show, hide the card instead of an empty "Actions" header.
  const showActions = isSuperAdmin && canTransition && poDropdownOverrideTransitions(po).length > 0;
  const canReceiveHere = canReceive && isPurchaseOrderReceivable(po);
  // What Create Bill would bill: received and not yet billed. Empty (button
  // hidden) until something has been received, and again once it's all billed.
  const billableLines = poBillableLines(po);
  const canCreateBillHere = canConvertToBill && billableLines.length > 0;
  // Same grant as Send to Vendor, and only once the vendor already has the order.
  const canResendHere = canTransition && PO_RESENDABLE_STATUSES.has(po.statusCode);

  async function handleExportPdf() {
    if (!po) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportPurchasesRecordToPdf } = await import('@/lib/purchasesPdfExport');
      // The three size columns only appear when some line states a size.
      const thick = anyThickness(po.items);
      const sized = anyDimensions(po.items) || thick;
      await exportPurchasesRecordToPdf({
        recordType: 'purchase_order',
        title: po.purchaseOrderNumber || 'Purchase Order',
        recordNumber: po.purchaseOrderNumber,
        statusLabel: po.status,
        issueDate: fmtDate(po.orderDate),
        dueDate: po.expectedDate ? fmtDate(po.expectedDate) : undefined,
        dueDateLabel: 'Expected Date',
        counterpartyName: po.vendor.name,
        shipTo: {
          customerName: po.shipTo.name,
          attention: po.shipTo.attention,
          addrLine1: po.shipTo.addrLine1,
          addrLine2: po.shipTo.addrLine2,
          suiteUnit: po.shipTo.suiteUnit,
          city: po.shipTo.city,
          zip: po.shipTo.zip,
          phone: po.shipTo.phone,
          email: po.shipTo.email,
        },
        notesText: po.notes || undefined,
        termsText: po.termsConditions || undefined,
        sections: [
          {
            title: 'Primary Information',
            rows: [
              ['Reference #', po.referenceNumber || ''],
              ['Sales Tax %', `${po.salesTaxPercent}%`],
              ['Memo', po.memo || ''],
            ],
          },
        ],
        itemsTable: {
          head: ['#', 'Item', 'SKU', ...(sized ? PDF_DIMENSION_HEAD : []), ...(thick ? [PDF_THICKNESS_HEAD] : []), 'Unit', 'Qty', 'Received', 'Unit Price', 'Disc %', 'Tax %', 'Total'],
          rows: po.items.map((line) => [
            String(line.lineNumber),
            line.itemName || line.description || '—',
            line.sku || '—',
            ...(sized ? dimensionCells(line, line.expectedSlabs) : []),
            ...(thick ? [thicknessPdfCell(line)] : []),
            unitLabel(line.unitCode) || '—',
            String(line.quantity),
            String(line.qtyReceived),
            currency(line.unitPrice),
            `${line.discountPercent}%`,
            `${line.taxPercent}%`,
            currency(line.lineTotal),
          ]),
          descriptions: po.items.map((line) => line.description || undefined),
          numericFrom: sized ? 3 : 4,
        },
        totals: [
          { label: 'Subtotal', value: currency(po.subtotal) },
          { label: 'Discount', value: currency(po.discountTotal) },
          { label: 'Tax', value: currency(po.taxTotal) },
          { label: 'Shipping', value: currency(po.shippingCharge) },
          { label: 'Adjustment', value: currency(po.adjustment) },
          { label: 'Grand Total', value: currency(po.grandTotal), bold: true },
        ],
      });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, 'Failed to export PDF.'));
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <CrmPageHeader
        backLabel="Purchase Orders"
        onBack={() => navigate('/purchases/purchase_order')}
        icon={Package}
        title={po.purchaseOrderNumber || 'Purchase Order'}
        subtitle={po.vendor.name}
        recordNumber={po.purchaseOrderNumber}
        statusBadge={<Badge color={color}>{po.status}</Badge>}
        actions={(
          <PurchaseOrderHeaderActions
            order={{ statusCode: po.statusCode, approvalStatus: po.approvalStatus, gated: po.gated, nextStatusCodes: po.nextStatusCodes }}
            canTransition={canTransition}
            onTransition={(toCode) => transition.mutate({ toStatusCode: toCode })}
            transitioning={transition.isPending}
            actions={{
              onReceive: canReceiveHere ? () => navigate(`/purchases/item_receipt/new?po=${id}`) : undefined,
              onCreateBill: canCreateBillHere ? () => setConvertOpen(true) : undefined,
              onResend: canResendHere ? () => setResendOpen(true) : undefined,
            }}
          />
        )}
      />

      {transition.isError && (
        <p role="alert" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(transition.error, 'Failed to change status.')}
        </p>
      )}

      <RecordApprovalBanner
        record={po}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'purchase order', run: (reason) => purchaseOrderService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {po.gated && approve.isError && (
        <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve purchase order.')}
        </p>
      )}

      {/* Tab bar */}
      <div className="flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-stone-200 bg-white px-5 3xl:px-12 4xl:px-16 modal-scrollbar py-2.5">
        <div role="tablist" className={TAB_LIST_CLASS}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={tabClass(activeTab === tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">
        {/* Left column */}
        {/* The Communication tab fills the column, so its reply box can sit at the
            bottom of the screen even when the conversation is empty. */}
        <div className={cn('flex-1 space-y-3 min-w-0', activeTab === 'communication' && 'flex flex-col')}>
          {activeTab === 'overview' && (
            <>
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Order Date" value={fmtDate(po.orderDate)} />
                  <ReadonlyField label="Expected Date" value={po.expectedDate ? fmtDate(po.expectedDate) : undefined} />
                  <ReadonlyField label="Reference #" value={po.referenceNumber} />
                  <ReadonlyField label="Sales Tax %" value={`${po.salesTaxPercent}%`} />
                  {po.memo && <ReadonlyField label="Memo" value={po.memo} full />}
                  {po.notes && <ReadonlyField label="Notes" value={po.notes} full />}
                  {po.internalNotes && <ReadonlyField label="Internal Notes" value={po.internalNotes} full />}
                  {po.termsConditions && <ReadonlyField label="Terms & Conditions" value={po.termsConditions} full />}
                </div>
              </ModernSection>
              <ModernSection title="Ship To" index={1}>
                <AddressBlock addr={po.shipTo} />
              </ModernSection>
              <div className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <Total label="Subtotal" value={po.subtotal} />
                  <Total label="Discount" value={po.discountTotal} />
                  <Total label="Tax" value={po.taxTotal} />
                  <Total label="Shipping" value={po.shippingCharge} />
                  <Total label="Adjustment" value={po.adjustment} />
                  <Total label="Grand Total" value={po.grandTotal} bold />
                </div>
              </div>
            </>
          )}

          {activeTab === 'items' && (
            <div className="overflow-x-auto modal-scrollbar rounded-lg border border-stone-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200">
                  <tr className="divide-x divide-stone-200">
                    {[
                      { label: '#' },
                      { label: 'Item' },
                      { label: 'Description' },
                      { label: 'SKU' },
                      ...SALES_SIZE_COLS,
                      { label: 'Unit' },
                      { label: 'Qty', right: true },
                      { label: 'Received' },
                      { label: 'Unit Price', right: true },
                      { label: 'Disc %', right: true },
                      { label: 'Tax %', right: true },
                      { label: 'Total', right: true },
                    ].map((h) => (
                      <th key={h.label} className={cn('px-3 py-2.5 text-2xs font-semibold uppercase tracking-wide text-stone-500 whitespace-nowrap', h.right && 'text-right')}>{h.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {/* Lines added from a kit sit under the kit's heading, as in Sales. */}
                  <KitLineRows lines={po.items} colSpan={PO_ITEM_COLUMNS} renderRow={(line, kitCls) => (
                    <tr className={cn('hover:bg-stone-50/50 divide-x divide-stone-100', kitCls)}>
                      <td className="px-3 py-2.5 text-stone-500 tabular-nums">{line.lineNumber}</td>
                      <td className="px-3 py-2.5 font-medium text-stone-800">
                        {line.itemName || line.description || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-stone-500 min-w-[200px] max-w-md whitespace-pre-wrap break-words">{line.description || '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-2xs text-stone-500">{line.sku || '—'}</td>
                      <LineSizeViewCells
                        size={{ length: line.length, width: line.width, slabs: line.expectedSlabs, thickness: line.thickness }}
                        unit={line.dimensionUnit}
                        units={line.unitCode}
                      />
                      <td className="px-3 py-2.5 text-stone-500 whitespace-nowrap" title={line.unitCode || undefined}>
                        {unitLabel(line.unitCode) || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{line.quantity}</td>
                      <td className="px-3 py-2.5">
                        <LineReceivingProgress line={line} />
                        {(line.expectedSlabs || line.slabsReceived) ? (
                          <p className="mt-1 text-2xs text-stone-500">{slabProgressText(line.slabsReceived ?? 0, line.expectedSlabs)}</p>
                        ) : null}
                        {line.slabsOnOrder ? (
                          <p className="mt-1 text-2xs text-stone-500">{line.slabsOnOrder} on order in Inventory</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{currency(line.unitPrice)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-500">{line.discountPercent}%</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-500">{line.taxPercent}%</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-800 font-semibold">{currency(line.lineTotal)}</td>
                    </tr>
                  )} />
                  {po.items.length === 0 && (
                    <tr><td colSpan={PO_ITEM_COLUMNS} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'receipts' && <PurchaseOrderReceiptsTab purchaseOrderId={id} />}
          {activeTab === 'communication' && <RecordCommunicationTab recordId={id} audience="vendor" canReply={canEdit} />}
          {activeTab === 'audit' && <PurchaseOrderAuditTab purchaseOrderId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Purchase Order Details">
          <WorkflowCard module="purchaseOrder" statusCode={po.statusCode} statusLabel={po.status} workflow={po.workflow} links={{ purchaseOrderId: po.id }} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/purchases/purchase_order/${id}/edit`, { state: { initialTab: 'files' } })}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              {canEdit && po.statusCode === 'DRFT' && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/purchase_order/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit purchase order
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="purchase order" addPath="/purchases/purchase_order/new" sourceId={id} />
              )}
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left disabled:opacity-60 disabled:cursor-not-allowed"
                aria-label="Export as PDF"
              >
                {exportingPdf ? <Loader2 className="size-4 text-stone-400 shrink-0 animate-spin" /> : <FileDown className="size-4 text-stone-400 shrink-0" />}
                {exportingPdf ? 'Exporting…' : 'Export PDF'}
              </button>
            </div>
            {exportPdfError && (
              <p role="alert" className="text-2xs text-destructive">{exportPdfError}</p>
            )}
          </div>

          {showActions && (
            <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
              <p className="text-xs font-semibold text-stone-500">Actions</p>
              <PurchaseOrderStatusControl
                order={{ statusCode: po.statusCode, approvalStatus: po.approvalStatus, gated: po.gated, nextStatusCodes: po.nextStatusCodes }}
                onChange={(toCode) => transition.mutate({ toStatusCode: toCode, force: true })}
                disabled={transition.isPending}
                variant="pill"
                excludeCodes={PO_DROPDOWN_HIDDEN_CODES}
              />
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <Badge color={color}>{po.status}</Badge>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Vendor</span>
              <button
                type="button"
                onClick={() => navigate(`/purchases/vendor/${po.vendor.id}`)}
                className="text-stone-700 hover:text-accent-foreground truncate max-w-[140px] transition-colors"
              >
                {po.vendor.name}
              </button>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(po.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(po.updatedAt)}</span>
            </div>
          </div>

          <DocumentSendHistory recordId={id} />

          {canDeleteHere && (
            <DangerZoneCard>
              <DeletePurchaseOrderDialog
                purchaseOrderId={id}
                label={`Purchase Order ${po.purchaseOrderNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
                  navigate('/purchases/purchase_order');
                }}
              />
            </DangerZoneCard>
          )}
        </SalesDetailSidebar>
      </div>

      <SendToCustomerDialog
        recordId={id}
        open={resendOpen}
        onOpenChange={setResendOpen}
        recipientEmail=""
        label={po.purchaseOrderNumber || 'This purchase order'}
        recipientKind="vendor"
        resend
        send={(key) => purchaseOrderService.resendToVendor(id, key)}
        onSent={() => {}}
      />

      {convertOpen && (
        <ConvertToBillDialog
          purchaseOrder={{ id, number: po.purchaseOrderNumber, vendorName: po.vendor.name }}
          lines={billableLines}
          onClose={() => setConvertOpen(false)}
          onConverted={(bill) => {
            setConvertOpen(false);
            queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
            queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
            navigate(`/purchases/vendor_bill/${bill.id}`);
          }}
        />
      )}

    </div>
  );
}

function ReadonlyField({ label, value, full }: { label: string; value?: string; full?: boolean }) {
  return (
    <div className={cn('space-y-1', full && 'col-span-full')}>
      <label className={fieldLabelCls}>{label}</label>
      <div className={readonlyCls}>{value || <span className="text-stone-500">—</span>}</div>
    </div>
  );
}

function AddressBlock({ addr }: { addr: { name?: string; attention?: string; addrLine1?: string; addrLine2?: string; suiteUnit?: string; city?: string; stateId?: number | null; countryId?: number | null; zip?: string; phone?: string; fax?: string; email?: string } }) {
  const lines = [
    addr.attention,
    [addr.addrLine1, addr.addrLine2].filter(Boolean).join(', '),
    [addr.suiteUnit, addr.city, addr.zip].filter(Boolean).join(', '),
    addr.phone && `Phone: ${addr.phone}`,
    addr.email && `Email: ${addr.email}`,
  ].filter(Boolean);

  if (lines.length === 0 && !addr.stateId && !addr.countryId) {
    return <p className="text-xs text-stone-500 italic">No address on file.</p>;
  }
  return (
    <div className="space-y-1 text-xs text-stone-700">
      {addr.name && <p className="font-semibold text-stone-900">{addr.name}</p>}
      {lines.map((line, i) => <p key={i} className="text-stone-600">{line}</p>)}
      <AddressGeoLine stateId={addr.stateId} countryId={addr.countryId} />
    </div>
  );
}

function Total({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div>
      <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <p className={cn('tabular-nums', bold ? 'text-sm font-bold text-stone-900' : 'text-xs font-semibold text-stone-600')}>
        {currency(value)}
      </p>
    </div>
  );
}
