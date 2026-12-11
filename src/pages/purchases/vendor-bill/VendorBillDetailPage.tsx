import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { FileCheck, Upload, Pencil, FileDown, Loader2, Ban, Wallet } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { vendorBillService } from '@/services/vendorBillService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { unitLabel } from '@/lib/unitLabels';
import { LineSizeViewCells } from '@/components/inventory/LineSizeCells';
import { KitLineRows } from '@/components/inventory/KitLineRows';
import { PDF_DIMENSION_HEAD, anyDimensions, dimensionCells } from '@/lib/lineDimensions';
import { PDF_THICKNESS_HEAD, SALES_SIZE_COLS, anyThickness, thicknessPdfCell } from '@/lib/lineThickness';
import {
  VB_STATUS_COLORS, VB_STATUS_CODES, VB_DELETABLE_STATUSES, VB_VOID_CODE, VB_PAYABLE_STATUSES,
  isVbTransitionBlocked, isVbConfirmedTransition, vbCanVoid, vbDropdownTransitions, vbNextCodes,
  type VbConfirmedCode,
} from '@/lib/vendorBillForm';
import { statusToastLabel } from '@/lib/statusToast';
import { VendorBillAuditTab } from './components/VendorBillAuditTab';
import { BillPaymentsTab } from './components/BillPaymentsTab';
import { DeleteVendorBillDialog } from './components/DeleteVendorBillDialog';
import { DangerZoneCard, DangerZoneAction } from '@/components/tenant/DangerZoneCard';
import { VendorBillStatusControl } from './components/VendorBillStatusControl';
import { ConfirmVendorBillStatusDialog } from './components/ConfirmVendorBillStatusDialog';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { RampSyncBadge } from '@/components/tenant/RampSyncBadge';
import { useRampOpenSync } from '@/hooks/useRampOpenSync';
import { SalesDetailSidebar } from '@/pages/sales/components/SalesDetailSidebar';
import { formatDateValue } from '@/lib/dateUtils';
import { formatMoney, currencyCodeFor } from '@/lib/formatMoney';
import { lookupService } from '@/services/lookupService';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'items', label: 'Items' },
  { key: 'payments', label: 'Payments' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;

// Poll the primary record so status/approval changes made by another user or
// tab show up without a manual reload — same cadence as NotificationBell's
// unread poll.
const DETAIL_POLL_MS = 60_000;
/** Columns in the Items table — a kit heading and the empty row span them all. */
const VB_ITEM_COLUMNS = 14;
type Tab = (typeof TABS)[number]['key'];

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function VendorBillDetailPage() {
  useRampOpenSync();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();
  // The terminal move (Paid / Void) awaiting confirmation, if any.
  const [confirmCode, setConfirmCode] = useState<VbConfirmedCode | null>(null);
  // Stable so the dialog's focus effect doesn't re-run (and re-steal focus) on
  // every page render.
  const cancelConfirm = useCallback(() => setConfirmCode(null), []);

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('vendor_bill', 'update');
  const canDelete = permissionsLoading || hasPermission('vendor_bill', 'delete');
  const canCopy = permissionsLoading || hasPermission('vendor_bill', 'create');
  const canTransition = permissionsLoading || hasPermission('vendor_bill', 'transition');
  const canRecordPayment = permissionsLoading || hasPermission('vendor_payment', 'create');

  const { data: bill, isLoading, error } = useQuery({
    queryKey: ['vendor-bill', id],
    queryFn: () => vendorBillService.getVendorBill(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });
  const currencyCode = currencyCodeFor(lookups, bill?.currencyId);
  const currency = (n: number | undefined) => formatMoney(n, currencyCode);

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (bill?.vendorBillNumber) {
      setLabel(id, bill.vendorBillNumber);
      return () => clearLabel(id);
    }
  }, [id, bill?.vendorBillNumber, setLabel, clearLabel]);

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => vendorBillService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['vendor-bill', id], updated);
      queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // vendorbill/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(VB_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  // Terminal moves (Paid / Void) ask first; every other move fires straight away.
  const requestTransition = (code: string) => {
    if (isVbConfirmedTransition(code)) setConfirmCode(code);
    else transition.mutate(code);
  };
  const runConfirmed = () => {
    if (!confirmCode) return;
    // Close on either outcome: a failure shows in the error banner under the header.
    transition.mutate(confirmCode, { onSettled: () => setConfirmCode(null) });
  };

  const approve = useMutation({
    mutationFn: () => vendorBillService.approve(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['vendor-bill', id], updated);
      queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['vendor-bill', id] });
    queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading vendor bill…" /></div>;
  if (!bill)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load vendor bill.')}</ErrorNote></div>;

  const color = VB_STATUS_COLORS[bill.statusCode] ?? '#a8a29e';
  // The bill API doesn't expose a credit_total field directly — it's derived
  // here as the gap between grandTotal - amountPaid and the server's own
  // balanceDue, which vendorbill.BalanceDue() computes as
  // grand_total - amount_paid - credit_total. Floored at 0 defensively; it
  // should never go negative in practice.
  const creditsApplied = Math.max(0, bill.grandTotal - bill.amountPaid - bill.balanceDue);
  const canDeleteHere = canDelete && VB_DELETABLE_STATUSES.has(bill.statusCode);
  // Settlement moves (Overdue / Partially Paid / Paid) have no manual button —
  // payment status follows Record Payment. Void is a Danger Zone button at the
  // bottom of the sidebar, and the approval moves (Submit, Approve, Recall) are
  // all the sidebar pill keeps. When none of those is left — a paid or void bill, or a user without
  // `vendor_bill:transition` — the pill would render nothing, so the card would
  // be an empty "Actions" header; hide it then (mirrors PurchaseOrderDetailPage).
  const pillCodes = canTransition ? vbDropdownTransitions(bill) : [];
  const showActions = pillCodes.length > 0;
  const canVoidHere = canTransition && vbCanVoid(bill);
  const voidBlocked = isVbTransitionBlocked(VB_VOID_CODE, bill.approvalStatus, bill.gated);

  async function handleExportPdf() {
    if (!bill) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportPurchasesRecordToPdf } = await import('@/lib/purchasesPdfExport');
      // The size columns only appear when some line states a size (or a thickness).
      const thick = anyThickness(bill.items);
      const sized = anyDimensions(bill.items) || thick;
      await exportPurchasesRecordToPdf({
        recordType: 'vendor_bill',
        title: bill.vendorBillNumber || 'Vendor Bill',
        recordNumber: bill.vendorBillNumber,
        statusLabel: bill.status,
        issueDate: fmtDate(bill.billDate),
        issueDateLabel: 'Bill Date',
        dueDate: bill.dueDate ? fmtDate(bill.dueDate) : undefined,
        keyAmount: { label: 'Balance Due', value: currency(bill.balanceDue) },
        counterpartyName: bill.vendor.name,
        notesText: bill.notes || undefined,
        termsText: bill.termsConditions || undefined,
        sections: [
          {
            title: 'Primary Information',
            rows: [
              ["Vendor's Invoice #", bill.vendorInvoiceNumber || ''],
              ['Reference #', bill.referenceNumber || ''],
              ['Sales Tax %', `${bill.salesTaxPercent}%`],
              ['Purchase Order', bill.purchaseOrder?.number || ''],
              ['Memo', bill.memo || ''],
            ],
          },
        ],
        itemsTable: {
          head: ['#', 'Item', 'SKU', ...(sized ? PDF_DIMENSION_HEAD : []), ...(thick ? [PDF_THICKNESS_HEAD] : []), 'Qty', 'Unit Price', 'Disc %', 'Tax %', 'Total'],
          rows: bill.items.map((line) => [
            String(line.lineNumber),
            line.itemName || line.description || '—',
            line.sku || '—',
            ...(sized ? dimensionCells(line) : []),
            ...(thick ? [thicknessPdfCell(line)] : []),
            String(line.quantity),
            currency(line.unitPrice),
            `${line.discountPercent}%`,
            `${line.taxPercent}%`,
            currency(line.lineTotal),
          ]),
          descriptions: bill.items.map((line) => line.description || undefined),
          numericFrom: 3,
        },
        totals: [
          { label: 'Subtotal', value: currency(bill.subtotal) },
          { label: 'Discount', value: currency(bill.discountTotal) },
          { label: 'Tax', value: currency(bill.taxTotal) },
          { label: 'Adjustment', value: currency(bill.adjustment) },
          { label: 'Grand Total', value: currency(bill.grandTotal), bold: true },
          { label: 'Amount Paid', value: currency(bill.amountPaid) },
          { label: 'Credits Applied', value: currency(creditsApplied) },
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
        backLabel="Vendor Bills"
        onBack={() => navigate('/purchases/vendor_bill')}
        icon={FileCheck}
        title={bill.vendorBillNumber || 'Vendor Bill'}
        subtitle={bill.vendor.name}
        recordNumber={bill.vendorBillNumber}
        statusBadge={(
          <>
            <Badge color={color}>{bill.status}</Badge>
            <RampSyncBadge entityType="vendor_bill" recordId={id} />
          </>
        )}
        actions={(
          <>
          <SubmitForApprovalButton
            nextCodes={vbNextCodes(bill)}
            gated={bill.gated}
            canTransition={canTransition}
            onTransition={requestTransition}
            transitioning={transition.isPending}
          />
          {canRecordPayment && VB_PAYABLE_STATUSES.has(bill.statusCode) && bill.balanceDue > 0 && (
            <button
              type="button"
              onClick={() => navigate(`/purchases/vendor_payment/new?fromBill=${encodeURIComponent(id)}`)}
              aria-label="Record payment for this vendor bill"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 shadow-sm transition-colors hover:bg-brand-hover"
            >
              <Wallet className="size-3.5" aria-hidden="true" />
              Record Payment
            </button>
          )}
          </>
        )}
      />

      {transition.isError && (
        <p role="alert" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(transition.error, 'Failed to change status.')}
        </p>
      )}

      <RecordApprovalBanner
        record={bill}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'vendor bill', run: (reason) => vendorBillService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {bill.gated && approve.isError && (
        <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve vendor bill.')}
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

      <div className="flex flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">
        {/* Left column */}
        <div className="flex-1 space-y-3 min-w-0">
          {activeTab === 'overview' && (
            <>
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Vendor's Invoice #" value={bill.vendorInvoiceNumber} />
                  <ReadonlyField label="Reference #" value={bill.referenceNumber} />
                  <ReadonlyField label="Bill Date" value={fmtDate(bill.billDate)} />
                  <ReadonlyField label="Due Date" value={bill.dueDate ? fmtDate(bill.dueDate) : undefined} />
                  <ReadonlyField label="Sales Tax %" value={`${bill.salesTaxPercent}%`} />
                  {bill.purchaseOrder && (
                    <div className="space-y-1">
                      <label className={fieldLabelCls}>Purchase Order</label>
                      <button
                        type="button"
                        onClick={() => navigate(`/purchases/purchase_order/${bill.purchaseOrder!.id}`)}
                        className={cn(readonlyCls, 'text-left text-accent-foreground hover:underline cursor-pointer')}
                      >
                        {bill.purchaseOrder.number}
                      </button>
                    </div>
                  )}
                  {bill.expense && (
                    <div className="space-y-1">
                      <label className={fieldLabelCls}>Expense Claim</label>
                      <button
                        type="button"
                        onClick={() => navigate(`/purchases/expense/${bill.expense!.id}`)}
                        aria-label={`Open expense claim ${bill.expense.number}`}
                        className={cn(readonlyCls, 'text-left text-accent-foreground hover:underline cursor-pointer')}
                      >
                        {bill.expense.number}
                      </button>
                    </div>
                  )}
                  {bill.memo && <ReadonlyField label="Memo" value={bill.memo} full />}
                  {bill.notes && <ReadonlyField label="Notes" value={bill.notes} full />}
                  {bill.internalNotes && <ReadonlyField label="Internal Notes" value={bill.internalNotes} full />}
                  {bill.termsConditions && <ReadonlyField label="Terms & Conditions" value={bill.termsConditions} full />}
                </div>
              </ModernSection>
              <div className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-8">
                  <Total currencyCode={currencyCode} label="Subtotal" value={bill.subtotal} />
                  <Total currencyCode={currencyCode} label="Discount" value={bill.discountTotal} />
                  <Total currencyCode={currencyCode} label="Tax" value={bill.taxTotal} />
                  <Total currencyCode={currencyCode} label="Adjustment" value={bill.adjustment} />
                  <Total currencyCode={currencyCode} label="Grand Total" value={bill.grandTotal} bold />
                  <Total currencyCode={currencyCode} label="Amount Paid" value={bill.amountPaid} />
                  <Total currencyCode={currencyCode} label="Credits Applied" value={creditsApplied} />
                  <Total currencyCode={currencyCode} label="Balance Due" value={bill.balanceDue} bold />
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
                  <KitLineRows lines={bill.items} colSpan={VB_ITEM_COLUMNS} renderRow={(line, kitCls) => (
                    <tr className={cn('hover:bg-stone-50/50 divide-x divide-stone-100', kitCls)}>
                      <td className="px-3 py-2.5 text-stone-500 tabular-nums">{line.lineNumber}</td>
                      <td className="px-3 py-2.5 font-medium text-stone-800">
                        {line.itemName || line.description || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-stone-500 max-w-[200px] truncate">{line.description || '—'}</td>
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
                    </tr>
                  )} />
                  {bill.items.length === 0 && (
                    <tr><td colSpan={VB_ITEM_COLUMNS} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'payments' && (
            <BillPaymentsTab vendorBillId={id} balanceDue={bill.balanceDue} vendor={bill.vendor} currencyCode={currencyCode} />
          )}
          {activeTab === 'audit' && <VendorBillAuditTab vendorBillId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Vendor Bill Details">
          <WorkflowCard module="vendorBill" statusCode={bill.statusCode} statusLabel={bill.status} workflow={bill.workflow} links={{ vendorBillId: bill.id, purchaseOrderId: bill.purchaseOrder?.id }} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/purchases/vendor_bill/${id}/edit`, { state: { initialTab: 'files' } })}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              {canEdit && bill.statusCode === 'DRFT' && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/vendor_bill/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit vendor bill
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="vendor bill" addPath="/purchases/vendor_bill/new" sourceId={id} />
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
              <VendorBillStatusControl
                order={{ statusCode: bill.statusCode, approvalStatus: bill.approvalStatus, gated: bill.gated, nextStatusCodes: pillCodes }}
                onChange={requestTransition}
                disabled={transition.isPending}
                variant="pill"
              />
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <Badge color={color}>{bill.status}</Badge>
            </div>
            {bill.approvalStatus && bill.approvalStatus !== 'none' && (
              <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
                <span className="text-stone-500">Approval</span>
                <span className={cn('font-medium', bill.approvalStatus === 'approved' ? 'text-emerald-600' : 'text-amber-600')}>
                  {bill.approvalStatus === 'approved' ? 'Approved' : 'Pending Approval'}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Vendor</span>
              <button
                type="button"
                onClick={() => navigate(`/purchases/vendor/${bill.vendor.id}`)}
                className="text-stone-700 hover:text-accent-foreground truncate max-w-[140px] transition-colors"
              >
                {bill.vendor.name}
              </button>
            </div>
            {bill.expense && (
              <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
                <span className="text-stone-500">Expense Claim</span>
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/expense/${bill.expense!.id}`)}
                  aria-label={`Open expense claim ${bill.expense.number}`}
                  className="text-stone-700 hover:text-accent-foreground truncate max-w-[140px] transition-colors"
                >
                  {bill.expense.number}
                </button>
              </div>
            )}
            {bill.purchaseOrder && (
              <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
                <span className="text-stone-500">Purchase Order</span>
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/purchase_order/${bill.purchaseOrder!.id}`)}
                  className="text-stone-700 hover:text-accent-foreground truncate max-w-[140px] transition-colors"
                >
                  {bill.purchaseOrder.number}
                </button>
              </div>
            )}
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(bill.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(bill.updatedAt)}</span>
            </div>
          </div>

          {(canVoidHere || canDeleteHere) && (
            <DangerZoneCard>
              {canVoidHere && (
                <DangerZoneAction
                  description="Void this vendor bill. It can no longer be paid or edited."
                  buttonLabel="Void vendor bill"
                  ariaLabel={`Void Vendor Bill ${bill.vendorBillNumber}`}
                  icon={Ban}
                  onClick={() => setConfirmCode(VB_VOID_CODE)}
                  disabled={voidBlocked || transition.isPending}
                  hint={voidBlocked ? 'Awaiting approval sign-off' : undefined}
                />
              )}
              {canDeleteHere && (
                <DeleteVendorBillDialog
                  vendorBillId={id}
                  label={`Vendor Bill ${bill.vendorBillNumber}`}
                  onDeleted={() => {
                    queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
                    navigate('/purchases/vendor_bill');
                  }}
                />
              )}
            </DangerZoneCard>
          )}
        </SalesDetailSidebar>
      </div>

      {confirmCode && (
        <ConfirmVendorBillStatusDialog
          target={confirmCode}
          billNumber={bill.vendorBillNumber}
          pending={transition.isPending}
          onConfirm={runConfirmed}
          onCancel={cancelConfirm}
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

function Total({ label, value, bold, currencyCode }: { label: string; value: number; bold?: boolean; currencyCode?: string }) {
  return (
    <div>
      <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <p className={cn('tabular-nums', bold ? 'text-sm font-bold text-stone-900' : 'text-xs font-semibold text-stone-600')}>
        {formatMoney(value, currencyCode)}
      </p>
    </div>
  );
}
