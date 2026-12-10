import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Undo2, Upload, Pencil, FileDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { refundService } from '@/services/refundService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { QuickBooksSyncBadge } from '@/components/tenant/QuickBooksSyncBadge';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { REFUND_STATUS_COLORS, REFUND_STATUS_CODES } from '@/lib/refundForm';
import { statusToastLabel } from '@/lib/statusToast';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { RefundAuditTab } from './components/RefundAuditTab';
import { RefundApplicationsTab } from './components/RefundApplicationsTab';
import { DeleteRefundDialog } from './components/DeleteRefundDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { SalesDetailSidebar } from './components/SalesDetailSidebar';
import { AmountsStrip } from './components/AmountsStrip';
import { RefundStatusControl } from './components/RefundStatusControl';
import { formatDateValue } from '@/lib/dateUtils';
import { CustomerLink } from '@/components/crm/CustomerLink';
import { useInitialTab } from '@/hooks/useInitialTab';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'applications', label: 'Applications' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;

// Poll the primary record so status/approval changes made by another user or
// tab show up without a manual reload — same cadence as NotificationBell's
// unread poll.
const DETAIL_POLL_MS = 60_000;
type Tab = (typeof TABS)[number]['key'];

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

export default function RefundDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>(useInitialTab<Tab>('overview'));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('refund', 'update');
  const canDelete = permissionsLoading || hasPermission('refund', 'delete');

  const { data: refund, isLoading, error } = useQuery({
    queryKey: ['refund', id],
    queryFn: () => refundService.getRefund(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
  });

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (refund?.refundNumber) {
      setLabel(id, refund.refundNumber);
      return () => clearLabel(id);
    }
  }, [id, refund?.refundNumber, setLabel, clearLabel]);

  // Inline status change from the sidebar's Status row — mirrors the Edit
  // page's transition mutation.
  const transition = useMutation({
    mutationFn: (toStatusCode: string) => refundService.transition(id, toStatusCode),
    onSuccess: (_data, toStatusCode) => {
      queryClient.invalidateQueries({ queryKey: ['refund', id] });
      queryClient.invalidateQueries({ queryKey: ['refunds'] });
      toast.success(`Moved to ${statusToastLabel(REFUND_STATUS_CODES, toStatusCode)}.`);
    },
  });

  const approve = useMutation({
    mutationFn: () => refundService.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['refund', id] });
      queryClient.invalidateQueries({ queryKey: ['refunds'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['refund', id] });
    queryClient.invalidateQueries({ queryKey: ['refunds'] });
    toast.success('Rejected — edit it to resubmit for approval.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading refund…" /></div>;
  if (!refund)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load refund.')}</ErrorNote></div>;

  const color = REFUND_STATUS_COLORS[refund.status] ?? '#a8a29e';

  async function handleExportPdf() {
    if (!refund) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportSalesDocToPdf } = await import('@/lib/salesPdfExport');
      await exportSalesDocToPdf({
        docType: 'refund',
        title: refund.refundNumber || 'Refund',
        recordNumber: refund.refundNumber,
        statusLabel: refund.status,
        customerName: refund.customer.name,
        issueDate: fmtDate(refund.refundDate),
        keyAmount: { label: 'Unapplied', value: currency(refund.unappliedAmount) },
        notesText: refund.memo || undefined,
        sections: [
          {
            title: 'Applications',
            rows: refund.applications.map((app) => [
              app.paymentNumber ? `Payment ${app.paymentNumber}` : `Credit Memo ${app.creditMemoNumber || '—'}`,
              currency(app.amount),
            ]),
          },
        ],
        totals: [
          { label: 'Amount', value: currency(refund.amount), bold: true },
          { label: 'Applied', value: currency(refund.appliedTotal) },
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
        backLabel="Refunds"
        onBack={() => navigate('/sales/refund')}
        icon={Undo2}
        title={refund.refundNumber || 'Refund'}
        subtitle={refund.customer.name}
        recordNumber={refund.refundNumber}
        statusBadge={(
          <>
            <Badge color={color}>{refund.status}</Badge>
            <QuickBooksSyncBadge entityType="refund" recordId={id} />
          </>
        )}
      />

      <RecordApprovalBanner
        record={refund}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'refund', run: (reason) => refundService.reject(id, reason), onRejected: handleRejected }}
      />
      {refund.gated && approve.isError && (
        <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve refund.')}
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
              {/* Amount / Applied / Unapplied only — a refund is scalar: no line
                  items, so no subtotal or tax to roll up (spec AD-1). */}
              <AmountsStrip
                items={[
                  { label: 'Amount', value: refund.amount, emphasis: 'strong' },
                  { label: 'Applied', value: refund.appliedTotal },
                  { label: 'Unapplied', value: refund.unappliedAmount, emphasis: 'key' },
                ]}
              />
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Refund Method" value={refund.method} />
                  <ReadonlyField label="Reference #" value={refund.referenceNumber} />
                  <ReadonlyField label="Refund Date" value={fmtDate(refund.refundDate)} />
                  {refund.currencyId && (
                    <ReadonlyField label="Currency" value={lookups?.currencies.find((c) => c.id === refund.currencyId)?.name ?? '—'} />
                  )}
                  {refund.reason && <ReadonlyField label="Reason" value={refund.reason} full />}
                  {refund.memo && <ReadonlyField label="Memo" value={refund.memo} full />}
                  {refund.internalNotes && <ReadonlyField label="Internal Notes" value={refund.internalNotes} full />}
                </div>
              </ModernSection>
            </>
          )}

          {activeTab === 'applications' && <RefundApplicationsTab refund={refund} />}
          {activeTab === 'audit' && <RefundAuditTab refundId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={!canEdit} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Refund Details">
          <WorkflowCard module="refund" statusCode={refund.statusCode} statusLabel={refund.status} workflow={refund.workflow} links={{ paymentId: refund.paymentId, invoiceId: refund.invoiceId }} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/refund/${id}/edit`, { state: { initialTab: 'files' } })}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Upload className="size-4 text-stone-400 shrink-0" aria-hidden="true" />
                  Upload file
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/refund/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" aria-hidden="true" />
                  Edit refund
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left disabled:opacity-60 disabled:cursor-not-allowed"
                aria-label="Export as PDF"
              >
                {exportingPdf ? <Loader2 className="size-4 text-stone-400 shrink-0 animate-spin" aria-hidden="true" /> : <FileDown className="size-4 text-stone-400 shrink-0" aria-hidden="true" />}
                {exportingPdf ? 'Exporting…' : 'Export PDF'}
              </button>
            </div>
            {exportPdfError && (
              <p role="alert" className="text-2xs text-destructive">{exportPdfError}</p>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <RefundStatusControl
                refund={refund}
                onChange={(code) => transition.mutate(code)}
                disabled={transition.isPending}
                variant="pill"
              />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Customer</span>
              <CustomerLink id={refund.customer.id} name={refund.customer.name} className="text-stone-700 truncate max-w-[140px] hover:text-accent-foreground hover:underline" />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(refund.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(refund.updatedAt)}</span>
            </div>
          </div>

          {canDelete && (
            <DangerZoneCard>
              <DeleteRefundDialog
                refundId={id}
                label={`Refund ${refund.refundNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['refunds'] });
                  navigate('/sales/refund');
                }}
              />
            </DangerZoneCard>
          )}
        </SalesDetailSidebar>
      </div>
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
