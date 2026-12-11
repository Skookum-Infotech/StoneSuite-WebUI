import { useState, useEffect, type ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ClipboardList, Upload, Pencil, ArrowRightLeft, FileDown, Loader2, ExternalLink } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { requisitionService } from '@/services/requisitionService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { RecordCommunicationTab } from '@/components/tenant/RecordCommunicationTab';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import {
  REQUISITION_STATUS_COLORS, REQUISITION_STATUS_CODES, REQN_DELETABLE_STATUSES, REQUISITION_ALLOWED_TRANSITIONS,
  PRIORITY_COLORS, priorityLabel, canConvertToPurchaseOrder,
} from '@/lib/requisitionForm';
import { statusToastLabel } from '@/lib/statusToast';
import { LineSizeViewCells } from '@/components/inventory/LineSizeCells';
import { KitLineRows } from '@/components/inventory/KitLineRows';
import { PDF_DIMENSION_HEAD, anyDimensions, dimensionCells } from '@/lib/lineDimensions';
import { PDF_THICKNESS_HEAD, SALES_SIZE_COLS, anyThickness, thicknessPdfCell } from '@/lib/lineThickness';
import { RequisitionAuditTab } from './components/RequisitionAuditTab';
import { DeleteRequisitionDialog } from './components/DeleteRequisitionDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { RequisitionStatusControl } from './components/RequisitionStatusControl';
import { ConvertToPurchaseOrderDialog } from './components/ConvertToPurchaseOrderDialog';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SalesDetailSidebar } from '@/pages/sales/components/SalesDetailSidebar';
import { formatDateValue } from '@/lib/dateUtils';
import { VendorLink } from '@/pages/purchases/vendor/components/VendorLink';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'items', label: 'Items' },
  { key: 'communication', label: 'Communication' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;
type Tab = (typeof TABS)[number]['key'];

// Poll the primary record so status/approval changes made by another user or
// tab show up without a manual reload — same cadence as NotificationBell's
// unread poll.
const DETAIL_POLL_MS = 60_000;
/** Columns in the Items table — a kit heading and the empty row span them all. */
const REQN_ITEM_COLUMNS = 12;

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

export default function RequisitionDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [convertOpen, setConvertOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('requisition', 'update');
  const canDelete = permissionsLoading || hasPermission('requisition', 'delete');
  const canCopy = permissionsLoading || hasPermission('requisition', 'create');
  const canTransition = permissionsLoading || hasPermission('requisition', 'transition');
  // Converting spawns a purchase order, so the server checks
  // purchase_order:create on top of requisition:read — mirror that here rather
  // than offering an action that would 403.
  const canCreatePo = permissionsLoading || hasPermission('purchase_order', 'create');

  const { data: reqn, isLoading, error } = useQuery({
    queryKey: ['requisition', id],
    queryFn: () => requisitionService.getRequisition(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  // Never show a raw record UUID in the breadcrumb — swap in the requisition
  // number once the record loads, and clear it on unmount.
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (reqn?.requisitionNumber) {
      setLabel(id, reqn.requisitionNumber);
      return () => clearLabel(id);
    }
  }, [id, reqn?.requisitionNumber, setLabel, clearLabel]);

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => requisitionService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['requisition', id], updated);
      queryClient.invalidateQueries({ queryKey: ['requisitions'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // requisition/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(REQUISITION_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  const approve = useMutation({
    mutationFn: () => requisitionService.approve(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['requisition', id], updated);
      queryClient.invalidateQueries({ queryKey: ['requisitions'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['requisition', id] });
    queryClient.invalidateQueries({ queryKey: ['requisitions'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading requisition…" /></div>;
  // A 404 here can mean "exists but is out of your scope" as well as "no such
  // record", so the copy stays non-committal about whether it exists.
  if (!reqn)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Requisition not available.')}</ErrorNote></div>;

  const color = REQUISITION_STATUS_COLORS[reqn.statusCode] ?? '#a8a29e';
  const priorityColor = PRIORITY_COLORS[reqn.priority] ?? '#a8a29e';
  // Bound once so the narrowing survives into the click handler below.
  const suggestedVendor = reqn.vendor;
  const canDeleteHere = canDelete && REQN_DELETABLE_STATUSES.has(reqn.statusCode);
  const requesterName = reqn.requestedByEmployeeId
    ? (lookups?.employees ?? []).find((e) => String(e.id) === String(reqn.requestedByEmployeeId))?.name
    : undefined;

  // The terminal status (CANC) has no legal transitions, and a user without
  // `requisition:transition` sees none either — in both cases the bar renders
  // nothing, so the card would be an empty "Actions" header. Hide it unless it
  // has real content (a transition, an approval gate, or a failed transition).
  const hasTransitions = canTransition && (REQUISITION_ALLOWED_TRANSITIONS[reqn.statusCode]?.length ?? 0) > 0;
  const showActions = hasTransitions || Boolean(transition.error);
  const showConvert = canCreatePo && canConvertToPurchaseOrder(reqn.statusCode, reqn.convertedPurchaseOrderId);

  async function handleExportPdf() {
    if (!reqn) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportPurchasesRecordToPdf } = await import('@/lib/purchasesPdfExport');
      // The size columns only appear when some line states a size (or a thickness).
      const thick = anyThickness(reqn.items);
      const sized = anyDimensions(reqn.items) || thick;
      await exportPurchasesRecordToPdf({
        recordType: 'requisition',
        title: reqn.requisitionNumber || 'Requisition',
        recordNumber: reqn.requisitionNumber,
        statusLabel: reqn.status,
        issueDate: fmtDate(reqn.createdAt),
        dueDate: reqn.neededByDate ? fmtDate(reqn.neededByDate) : undefined,
        dueDateLabel: 'Needed By',
        counterpartyLabel: 'Suggested Vendor',
        counterpartyName: reqn.vendor?.name,
        notesText: reqn.memo || undefined,
        sections: [
          {
            title: 'Primary Information',
            rows: [
              ['Requested By', requesterName ?? ''],
              ['Department', reqn.department || ''],
              ['Priority', priorityLabel(reqn.priority)],
              ['Sales Tax %', `${reqn.salesTaxPercent}%`],
            ],
          },
        ],
        itemsTable: {
          head: ['#', 'Item', 'SKU', ...(sized ? PDF_DIMENSION_HEAD : []), ...(thick ? [PDF_THICKNESS_HEAD] : []), 'Qty', 'Est. Unit Price', 'Amount'],
          rows: reqn.items.map((line) => [
            String(line.lineNumber),
            line.itemName || line.description || '—',
            line.sku || '—',
            ...(sized ? dimensionCells(line) : []),
            ...(thick ? [thicknessPdfCell(line)] : []),
            String(line.quantity),
            currency(line.estimatedUnitPrice),
            currency(line.estimatedAmount),
          ]),
          descriptions: reqn.items.map((line) => line.description || undefined),
          numericFrom: 3,
        },
        totals: [
          { label: 'Subtotal', value: currency(reqn.subtotal) },
          { label: 'Tax', value: currency(reqn.taxTotal) },
          { label: 'Estimated Total', value: currency(reqn.estimatedTotal), bold: true },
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
        backLabel="Requisitions"
        onBack={() => navigate('/purchases/requisition')}
        icon={ClipboardList}
        title={reqn.requisitionNumber || 'Requisition'}
        subtitle={reqn.department || undefined}
        recordNumber={reqn.requisitionNumber}
        statusBadge={<Badge color={color}>{reqn.status}</Badge>}
        actions={(
          <>
            <SubmitForApprovalButton
              nextCodes={reqn.nextStatusCodes ?? REQUISITION_ALLOWED_TRANSITIONS[reqn.statusCode] ?? []}
              gated={reqn.gated}
              canTransition={canTransition}
              onTransition={(code) => transition.mutate(code)}
              transitioning={transition.isPending}
            />
            {showConvert && (
              <button
                type="button"
                onClick={() => setConvertOpen(true)}
                aria-label="Convert this requisition to a purchase order"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 shadow-sm transition-colors hover:bg-brand-hover"
              >
                <ArrowRightLeft className="size-3.5" aria-hidden="true" />
                Convert to Purchase Order
              </button>
            )}
          </>
        )}
      />

      <RecordApprovalBanner
        record={reqn}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'requisition', run: (reason) => requisitionService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {reqn.gated && approve.isError && (
        <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve requisition.')}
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
              aria-label={`${tab.label} tab`}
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
                  <ReadonlyField label="Requested By" value={requesterName} />
                  <ReadonlyField label="Department" value={reqn.department} />
                  <ReadonlyField label="Needed By" value={reqn.neededByDate ? fmtDate(reqn.neededByDate) : undefined} />
                  <ReadonlyField label="Priority" value={priorityLabel(reqn.priority)} />
                  <ReadonlyField label="Suggested Vendor" value={reqn.vendor ? <VendorLink vendor={reqn.vendor} /> : undefined} />
                  <ReadonlyField label="Sales Tax %" value={`${reqn.salesTaxPercent}%`} />
                  {reqn.memo && <ReadonlyField label="Memo" value={reqn.memo} full />}
                </div>
              </ModernSection>
              <div className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Total label="Subtotal" value={reqn.subtotal} />
                  <Total label="Tax" value={reqn.taxTotal} />
                  <Total label="Estimated Total" value={reqn.estimatedTotal} bold />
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
                      { label: 'Units' },
                      { label: 'Qty', right: true },
                      { label: 'Est. Unit Price', right: true },
                      { label: 'Amount', right: true },
                    ].map((h) => (
                      <th key={h.label} className={cn('px-3 py-2.5 text-2xs font-semibold uppercase tracking-wide text-stone-500 whitespace-nowrap', h.right && 'text-right')}>{h.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {/* Lines added from a kit sit under the kit's heading, as in Sales. */}
                  <KitLineRows lines={reqn.items} colSpan={REQN_ITEM_COLUMNS} renderRow={(line, kitCls) => (
                    <tr className={cn('hover:bg-stone-50/50 divide-x divide-stone-100', kitCls)}>
                      <td className="px-3 py-2.5 text-stone-500 tabular-nums">{line.lineNumber}</td>
                      <td className="px-3 py-2.5 font-medium text-stone-800">
                        {line.itemName || line.description || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-stone-500 max-w-[200px] truncate">{line.description || '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-2xs text-stone-500">{line.sku || '—'}</td>
                      <LineSizeViewCells size={line} unit={line.dimensionUnit} units={line.unitCode} />
                      <td className="px-3 py-2.5 text-stone-500">{line.unitCode || '—'}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{line.quantity}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-600">{currency(line.estimatedUnitPrice)}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-800 font-semibold">{currency(line.estimatedAmount)}</td>
                    </tr>
                  )} />
                  {reqn.items.length === 0 && (
                    <tr><td colSpan={REQN_ITEM_COLUMNS} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'communication' && <RecordCommunicationTab recordId={id} audience="internal" canReply={canEdit} />}
          {activeTab === 'audit' && <RequisitionAuditTab requisitionId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Requisition Details">
          <WorkflowCard module="requisition" statusCode={reqn.statusCode} statusLabel={reqn.status} workflow={reqn.workflow} links={{ purchaseOrderId: reqn.convertedPurchaseOrderId }} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/purchases/requisition/${id}/edit`, { state: { initialTab: 'files' } })}
                aria-label="Upload a file to this requisition"
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              {canEdit && reqn.statusCode === 'DRFT' && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/requisition/${id}/edit`)}
                  aria-label="Edit this requisition"
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit requisition
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="requisition" addPath="/purchases/requisition/new" sourceId={id} />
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
              <RequisitionStatusControl
                order={{ statusCode: reqn.statusCode, approvalStatus: reqn.approvalStatus, gated: reqn.gated, nextStatusCodes: reqn.nextStatusCodes }}
                onChange={(toCode) => transition.mutate(toCode)}
                disabled={transition.isPending}
                variant="pill"
              />
              {transition.error && (
                <p role="alert" className="text-2xs text-destructive">{apiErrorMessage(transition.error, 'Failed to change status.')}</p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <Badge color={color}>{reqn.status}</Badge>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Priority</span>
              <Badge color={priorityColor}>{priorityLabel(reqn.priority)}</Badge>
            </div>
            {suggestedVendor && (
              <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
                <span className="text-stone-500">Suggested Vendor</span>
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/vendor/${suggestedVendor.id}`)}
                  aria-label={`Open vendor ${suggestedVendor.name}`}
                  className="text-stone-700 hover:text-accent-foreground truncate max-w-[140px] transition-colors"
                >
                  {suggestedVendor.name}
                </button>
              </div>
            )}
            {reqn.convertedPurchaseOrderId && (
              <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
                <span className="text-stone-500">Purchase Order</span>
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/purchase_order/${reqn.convertedPurchaseOrderId}`)}
                  aria-label="Open the purchase order this requisition became"
                  className="inline-flex items-center gap-1 text-stone-700 hover:text-accent-foreground transition-colors"
                >
                  View
                  <ExternalLink className="size-3" />
                </button>
              </div>
            )}
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(reqn.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(reqn.updatedAt)}</span>
            </div>
          </div>

          {canDeleteHere && (
            <DangerZoneCard>
              <DeleteRequisitionDialog
                requisitionId={id}
                label={`Requisition ${reqn.requisitionNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['requisitions'] });
                  navigate('/purchases/requisition');
                }}
              />
            </DangerZoneCard>
          )}
        </SalesDetailSidebar>
      </div>

      {convertOpen && (
        <ConvertToPurchaseOrderDialog
          requisitionId={id}
          requisitionNumber={reqn.requisitionNumber}
          suggestedVendor={reqn.vendor}
          onClose={() => setConvertOpen(false)}
          onConverted={(result) => {
            setConvertOpen(false);
            // Both a fresh conversion and an idempotent replay (created:false)
            // land on the purchase order — the requisition is refetched so its
            // convertedPurchaseOrderId link appears if the user comes back.
            queryClient.invalidateQueries({ queryKey: ['requisition', id] });
            queryClient.invalidateQueries({ queryKey: ['requisitions'] });
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            navigate(`/purchases/purchase_order/${result.purchaseOrderId}`);
          }}
        />
      )}
    </div>
  );
}

function ReadonlyField({ label, value, full }: { label: string; value?: ReactNode; full?: boolean }) {
  return (
    <div className={cn('space-y-1', full && 'col-span-full')}>
      <label className={fieldLabelCls}>{label}</label>
      <div className={readonlyCls}>{value || <span className="text-stone-500">—</span>}</div>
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
