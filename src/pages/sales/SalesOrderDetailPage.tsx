import { useState, useEffect } from 'react';
import { AddressGeoLine } from '@/components/tenant/AddressGeoLine';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ShoppingCart, Upload, Pencil, ArrowRightLeft, Loader2, Wrench, FileDown, Send, PencilRuler, Receipt } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { salesOrderService } from '@/services/salesOrderService';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { useSalesOrderDownstream } from '@/hooks/useSalesOrderDownstream';
import { fabricationService } from '@/services/fabricationService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { KitLineRows } from '@/components/inventory/KitLineRows';
import { unitLabel } from '@/lib/unitLabels';
import { LineSizeViewCells } from '@/components/inventory/LineSizeCells';
import { SALES_SIZE_COLS } from '@/lib/lineThickness';
import { SO_DRAFT_CODE, SO_STATUS_COLORS, SO_STATUS_CODES, FULFILLMENT_STATUS_LABELS, FULFILLMENT_STATUS_COLORS, SO_CONVERTIBLE_STATUSES, canSendSalesOrder, needsApproval, soNextCodes, validateForSend } from '@/lib/salesOrderForm';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { statusToastLabel } from '@/lib/statusToast';
import { SalesOrderInventoryTab } from './components/SalesOrderInventoryTab';
import { StockShortageBanner } from './components/StockShortageBanner';
import { SalesOrderSchedulingTab } from './components/SalesOrderSchedulingTab';
import { SalesOrderDrawingTab } from './components/SalesOrderDrawingTab';
import { SalesOrderAuditTab } from './components/SalesOrderAuditTab';
import { RecordCommunicationTab } from '@/components/tenant/RecordCommunicationTab';
import { DeleteSalesOrderDialog } from './components/DeleteSalesOrderDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { DocumentSendHistory } from '@/components/tenant/DocumentSendHistory';
import { SendToCustomerDialog } from '@/components/tenant/SendToCustomerDialog';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SalesDetailSidebar } from './components/SalesDetailSidebar';
import { AmountsStrip } from './components/AmountsStrip';
import { SalesOrderStatusControl } from './components/SalesOrderStatusControl';
import { CustomerOrderFormAction } from './components/CustomerOrderFormAction';
import { formatDateValue } from '@/lib/dateUtils';
import { isPortalSession } from '@/store/useAuthStore';
import { CustomerLink } from '@/components/crm/CustomerLink';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'items', label: 'Items' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'scheduling', label: 'Scheduling' },
  { key: 'communication', label: 'Communication' },
  { key: 'drawing', label: 'Drawing' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;
type Tab = (typeof TABS)[number]['key'];

// Tabs a customer-portal session never gets: both read staff-only endpoints
// (the production schedule, the order's email thread with the customer, and
// the internal production drawing).
const STAFF_ONLY_TABS: readonly Tab[] = ['scheduling', 'communication', 'drawing'];

// The tab a `?tab=` link asks for — the Activity Planner's cards open the
// Scheduling tab. Anything unknown, or a tab this session doesn't have (a
// customer has no Scheduling or Communication tab), falls back to Overview.
function tabFromParam(raw: string | null): Tab {
  const match = TABS.find((t) => t.key === raw);
  if (!match || (STAFF_ONLY_TABS.includes(match.key) && isPortalSession())) return 'overview';
  return match.key;
}

// Poll the primary record so status/approval changes made by another user or
// tab show up without a manual reload — same cadence as NotificationBell's
// unread poll.
const DETAIL_POLL_MS = 60_000;

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

export default function SalesOrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>(() => tabFromParam(searchParams.get('tab')));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendErrors, setSendErrors] = useState<string[]>([]);
  const [sendSuccess, setSendSuccess] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('sales_order', 'update');
  const canTransition = permissionsLoading || hasPermission('sales_order', 'transition');
  const canDelete = permissionsLoading || hasPermission('sales_order', 'delete');
  const canCopy = permissionsLoading || hasPermission('sales_order', 'create');
  // Convert targets a new Invoice, so gate on the Invoice module's create
  // permission (backend checks source sales_order:read + target invoice:create).
  const canConvert = permissionsLoading || hasPermission('invoice', 'create');
  const canViewInvoice = permissionsLoading || hasPermission('invoice', 'read');
  // A fabrication job always originates from a sales order (backend spec
  // §2.2), so gate this on installation:create.
  const canFabricate = permissionsLoading || hasPermission('installation', 'create');

  const { data: order, isLoading, error } = useQuery({
    queryKey: ['sales-order', id],
    queryFn: () => salesOrderService.getOrder(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
  });

  // A sales order converts to one invoice only (backend uq_invoice_sales_order_once).
  // Once it exists, the header offers to open it instead of "creating" it again.
  // Shares its query with the Progress Bar, so this costs no extra request.
  const downstream = useSalesOrderDownstream({ id: order?.id, number: order?.salesOrderNumber, customerName: order?.customer?.name });
  const existingInvoice = Array.isArray(downstream.invoice) ? downstream.invoice[0] : downstream.invoice;

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (order?.salesOrderNumber) {
      setLabel(id, order.salesOrderNumber);
      return () => clearLabel(id);
    }
  }, [id, order?.salesOrderNumber, setLabel, clearLabel]);

  // created: false just means an Invoice already exists for this order
  // (idempotent replay) — either way, navigate to it.
  const convert = useMutation({
    mutationFn: () => salesOrderService.convertToInvoice(id),
    onSuccess: ({ invoice }) => {
      // The order's progress card now has an invoice; refresh it and the lists.
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      navigate(`/sales/invoice/${invoice.id}`);
    },
  });

  // The request id is stable across retries for this order, so a second click
  // after a timeout returns the job already created rather than opening another.
  const fabricateKey = useIdempotencyKey();
  const fabricate = useMutation({
    mutationFn: () => fabricationService.fabricateFromOrder(id, undefined, fabricateKey.keyFor(id)),
    onSuccess: (job) => {
      fabricateKey.reset();
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      navigate(`/sales/installation/${job.id}`);
    },
  });

  // Inline status change from the sidebar's Status row — mirrors the Edit
  // page's transition mutation (see EditSalesOrderPage.tsx).
  const transition = useMutation({
    mutationFn: (toStatusCode: string) => salesOrderService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // salesorder/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(SO_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  // Records this user's sign-off (AD-10) — shown via the banner only while
  // order.approvalStatus === 'pending'. A non-approver who tries anyway gets
  // ApprovalBanner's own "not authorized" dialog; the backend still enforces
  // this regardless (403 ErrNotApprover).
  const approve = useMutation({
    mutationFn: () => salesOrderService.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
    queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading sales order…" /></div>;
  if (!order)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load sales order.')}</ErrorNote></div>;

  const color = SO_STATUS_COLORS[order.status] ?? '#a8a29e';
  // The production schedule and the customer email thread are internal, with
  // staff-only endpoints, so a customer-portal session doesn't get their tabs.
  const visibleTabs = isPortalSession() ? TABS.filter((t) => !STAFF_ONLY_TABS.includes(t.key)) : TABS;

  async function handleExportPdf() {
    if (!order) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { downloadServerDocPdf } = await import('@/lib/serverDocPdf');
      await downloadServerDocPdf({ recordId: id, docType: 'sales_order', recordNumber: order.salesOrderNumber });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, 'Failed to export PDF.'));
    } finally {
      setExportingPdf(false);
    }
  }

  function handleSendClick() {
    if (!order) return;
    setSendSuccess(undefined);
    const errors = validateForSend(order);
    if (errors.length > 0) {
      setSendErrors(errors);
      return;
    }
    setSendErrors([]);
    setSendDialogOpen(true);
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <CrmPageHeader
        backLabel="Sales Orders"
        onBack={() => navigate('/sales/sales_order')}
        icon={ShoppingCart}
        title={order.salesOrderNumber || 'Sales Order'}
        subtitle={order.customer.name}
        recordNumber={order.salesOrderNumber}
        statusBadge={<Badge color={color}>{order.status}</Badge>}
        actions={(
          <>
            <SubmitForApprovalButton
              nextCodes={soNextCodes(order)}
              gated={needsApproval(order)}
              canTransition={canTransition}
              onTransition={(code) => transition.mutate(code)}
              transitioning={transition.isPending}
            />
            <CustomerOrderFormAction orderId={id} isDraft={order.statusCode === SO_DRAFT_CODE} />
            {existingInvoice && canViewInvoice && (
              <button
                type="button"
                onClick={() => navigate(`/sales/invoice/${existingInvoice.id}`)}
                aria-label={`View invoice ${existingInvoice.number}`}
                title={`Open ${existingInvoice.number}, the invoice created from this order`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
              >
                <Receipt className="size-3.5" />
                View Invoice
              </button>
            )}
            {!existingInvoice && canConvert && SO_CONVERTIBLE_STATUSES.has(order.statusCode) && (
              <button
                type="button"
                onClick={() => convert.mutate()}
                aria-label="Create invoice from this sales order"
                disabled={convert.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                {convert.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRightLeft className="size-3.5" />}
                Create Invoice
              </button>
            )}
            {canFabricate && SO_CONVERTIBLE_STATUSES.has(order.statusCode) && (
              <button
                type="button"
                onClick={() => fabricate.mutate()}
                disabled={fabricate.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                {fabricate.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Wrench className="size-3.5" />}
                Create Fabrication Job
              </button>
            )}
          </>
        )}
      />

      {convert.isError && (
        <p role="alert" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(convert.error, 'Failed to convert sales order.')}
        </p>
      )}
      {fabricate.isError && (
        <p role="alert" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(fabricate.error, 'Failed to create fabrication job.')}
        </p>
      )}

      <StockShortageBanner orderNumber={order.salesOrderNumber} shortages={order.stockShortages ?? []} />

      <RecordApprovalBanner
        record={order}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'sales order', run: (reason) => salesOrderService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {order.gated && approve.isError && (
        <p role="alert" className="border-b border-amber-200 bg-amber-50 px-5 pb-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve sales order.')}
        </p>
      )}

      {/* Tab bar */}
      <div className="flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-stone-200 bg-white px-5 3xl:px-12 4xl:px-16 modal-scrollbar py-2.5">
        <div role="tablist" className={TAB_LIST_CLASS}>
          {visibleTabs.map((tab) => (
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
              <AmountsStrip
                items={[
                  { label: 'Subtotal', value: order.subtotal },
                  { label: 'Discount', value: order.discountTotal },
                  { label: 'Tax', value: order.taxTotal },
                  { label: 'Grand Total', value: order.grandTotal, emphasis: 'key' },
                ]}
              />
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Order Date" value={fmtDate(order.orderDate)} />
                  <ReadonlyField
                    label="Scheduled Installation Date"
                    value={order.scheduledInstallDate ? fmtDate(order.scheduledInstallDate) : undefined}
                  />
                  <ReadonlyField label="PO Number" value={order.poNumber} />
                  <ReadonlyField label="Payment Due Date" value={order.paymentDueDate ? fmtDate(order.paymentDueDate) : undefined} />
                  <ReadonlyField label="Sales Tax %" value={`${order.salesTaxPercent}%`} />
                  {order.currencyId && (
                    <ReadonlyField label="Currency" value={lookups?.currencies.find((c) => c.id === order.currencyId)?.name ?? '—'} />
                  )}
                  {order.paymentTermsId && (
                    <ReadonlyField label="Payment Terms" value={lookups?.paymentTerms.find((p) => p.id === order.paymentTermsId)?.name ?? '—'} />
                  )}
                  {order.priceLevelId && (
                    <ReadonlyField label="Price Level" value={lookups?.priceLevels.find((p) => p.id === order.priceLevelId)?.name ?? '—'} />
                  )}
                  {order.memo && <ReadonlyField label="Memo" value={order.memo} full />}
                </div>
              </ModernSection>
              <ModernSection title="Bill To" index={1}>
                <AddressBlock addr={order.billing} />
              </ModernSection>
              <ModernSection title="Ship To" index={2}>
                <AddressBlock addr={order.shipping} />
              </ModernSection>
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
                      { label: 'SKU' },
                      ...SALES_SIZE_COLS,
                      { label: 'Unit' },
                      { label: 'Qty', right: true },
                      { label: 'Unit Price', right: true },
                      { label: 'Disc %', right: true },
                      { label: 'Tax %', right: true },
                      { label: 'Total', right: true },
                      { label: 'Fulfillment' },
                    ].map((h) => (
                      <th key={h.label} className={cn('px-3 py-2.5 text-2xs font-semibold uppercase tracking-wide text-stone-500 whitespace-nowrap', h.right && 'text-right')}>{h.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  <KitLineRows lines={order.items} colSpan={14} renderRow={(line, kitCls) => (
                    <tr className={cn('hover:bg-stone-50/50 divide-x divide-stone-100', kitCls)}>
                      <td className="px-3 py-2.5 text-stone-500 tabular-nums">{line.lineNumber}</td>
                      <td className="px-3 py-2.5 font-medium text-stone-800">
                        {line.itemName || line.description || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-2xs text-stone-500">{line.sku || '—'}</td>
                      <LineSizeViewCells size={line} unit={line.dimensionUnit} units={line.unitCode} />
                      <td className="px-3 py-2.5 text-stone-500 whitespace-nowrap" title={line.unitCode || undefined}>
                        {unitLabel(line.unitCode) || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{line.quantity}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{currency(line.unitPrice)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-500">{line.discountPercent}%</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-500">{line.taxPercent}%</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-800 font-semibold">{currency(line.lineTotal)}</td>
                      <td className="px-3 py-2.5">
                        <Badge color={FULFILLMENT_STATUS_COLORS[line.status]} size="sm">
                          {FULFILLMENT_STATUS_LABELS[line.status]}
                        </Badge>
                      </td>
                    </tr>
                  )} />
                  {order.items.length === 0 && (
                    <tr><td colSpan={14} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'inventory' && <SalesOrderInventoryTab orderId={id} />}
          {activeTab === 'scheduling' && (
            <SalesOrderSchedulingTab orderId={id} installDate={order.scheduledInstallDate} canEdit={canEdit} />
          )}
          {activeTab === 'communication' && <RecordCommunicationTab recordId={id} audience="customer" canReply={canEdit} />}
          {activeTab === 'drawing' && <SalesOrderDrawingTab orderId={id} orderNumber={order.salesOrderNumber} canEdit={canEdit} />}
          {activeTab === 'audit' && <SalesOrderAuditTab orderId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={!canEdit} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Order Details">
          <WorkflowCard module="salesOrder" statusCode={order.statusCode} statusLabel={order.status} workflow={order.workflow} links={{ salesOrderId: order.id }} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/sales_order/${id}/edit`, { state: { initialTab: 'files' } })}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Upload className="size-4 text-stone-400 shrink-0" />
                  Upload file
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/sales_order/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit sales order
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="sales order" addPath="/sales/sales_order/new" sourceId={id} />
              )}
              <button
                type="button"
                onClick={() => navigate(`/sales/sales_order/${id}/drawing`)}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                aria-label="Open drawing editor"
              >
                <PencilRuler className="size-4 text-stone-400 shrink-0" />
                Drawing editor
              </button>
              {/* Sending moves no status here, so the gate is the approval flow
                  itself: a Draft that still owes submission, or an order waiting
                  on sign-off, must not reach the customer yet. */}
              {canEdit && canSendSalesOrder(order) && (
                <button
                  type="button"
                  onClick={handleSendClick}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                  aria-label="Send sales order to customer"
                >
                  <Send className="size-4 text-stone-400 shrink-0" />
                  Send to Customer
                </button>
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
            {sendErrors.length > 0 && (
              <div role="alert" className="space-y-0.5">
                {sendErrors.map((e) => (
                  <p key={e} className="text-2xs text-destructive">{e}</p>
                ))}
              </div>
            )}
            {sendSuccess && (
              <p role="status" className="text-2xs text-emerald-600">{sendSuccess}</p>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <SalesOrderStatusControl
                order={order}
                onChange={(code) => transition.mutate(code)}
                disabled={transition.isPending}
                variant="pill"
              />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Customer</span>
              <CustomerLink id={order.customer.id} name={order.customer.name} className="text-stone-700 truncate max-w-[140px] hover:text-accent-foreground hover:underline" />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(order.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(order.updatedAt)}</span>
            </div>
          </div>

          <DocumentSendHistory recordId={id} />

          {canDelete && (
            <DangerZoneCard>
              <DeleteSalesOrderDialog
                orderId={id}
                label={`Sales Order ${order.salesOrderNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
                  navigate('/sales/sales_order');
                }}
              />
            </DangerZoneCard>
          )}
        </SalesDetailSidebar>
      </div>

      <SendToCustomerDialog
        recordId={id}
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        recipientEmail={order.billing.email ?? ''}
        label={`Sales Order ${order.salesOrderNumber}`}
        onSent={(result) =>
          setSendSuccess(
            result.sentTo.length ? `Sent to ${result.sentTo.join(', ')}.` : 'Send completed, but no recipients were found.',
          )
        }
      />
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

function AddressBlock({ addr }: { addr: { customerName?: string; attention?: string; addrLine1?: string; addrLine2?: string; suiteUnit?: string; city?: string; stateId?: number | null; countryId?: number | null; zip?: string; phone?: string; fax?: string; email?: string } }) {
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
      {addr.customerName && <p className="font-semibold text-stone-900">{addr.customerName}</p>}
      {lines.map((line, i) => <p key={i} className="text-stone-600">{line}</p>)}
      <AddressGeoLine stateId={addr.stateId} countryId={addr.countryId} />
    </div>
  );
}
