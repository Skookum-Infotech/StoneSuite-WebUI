import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Wallet, Upload, Pencil, FileDown, FilePlus, Loader2 } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { expenseService } from '@/services/expenseService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { ApprovalBanner } from '@/components/tenant/ApprovalBanner';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import {
  EXPENSE_STATUS_COLORS, EXPENSE_STATUS_CODES, EXPENSE_DELETABLE_STATUSES, EXPENSE_ALLOWED_TRANSITIONS, canRejectExpense,
} from '@/lib/expenseForm';
import { statusToastLabel } from '@/lib/statusToast';
import { VB_STATUS_COLORS } from '@/lib/vendorBillForm';
import { ExpenseAuditTab } from './components/ExpenseAuditTab';
import { DeleteExpenseDialog } from './components/DeleteExpenseDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { ExpenseStatusControl } from './components/ExpenseStatusControl';
import { RejectExpenseDialog } from './components/RejectExpenseDialog';
import { SalesDetailSidebar } from '@/pages/sales/components/SalesDetailSidebar';
import { formatDateValue } from '@/lib/dateUtils';
import { useInitialTab } from '@/hooks/useInitialTab';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'items', label: 'Items' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;
type Tab = (typeof TABS)[number]['key'];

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

export default function ExpenseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>(useInitialTab<Tab>('overview'));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('expense', 'update');
  const canDelete = permissionsLoading || hasPermission('expense', 'delete');
  const canCopy = permissionsLoading || hasPermission('expense', 'create');
  const canTransition = permissionsLoading || hasPermission('expense', 'transition');
  const canCreateBill = canTransition && (permissionsLoading || hasPermission('vendor_bill', 'create'));

  const { data: exp, isLoading, error } = useQuery({
    queryKey: ['expense', id],
    queryFn: () => expenseService.getExpense(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  // Never show a raw record UUID in the breadcrumb — swap in the expense
  // number once the record loads, and clear it on unmount.
  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (exp?.expenseNumber) {
      setLabel(id, exp.expenseNumber);
      return () => clearLabel(id);
    }
  }, [id, exp?.expenseNumber, setLabel, clearLabel]);

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => expenseService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['expense', id], updated);
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // expense/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(EXPENSE_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  const approve = useMutation({
    mutationFn: () => expenseService.approve(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['expense', id], updated);
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      toast.success('Approved.');
    },
  });

  // Raises the Draft vendor bill for an approved claim that has none -- one approved
  // before bills were automatic, or whose bill was voided.
  const createBill = useMutation({
    mutationFn: () => expenseService.createBill(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['expense', id], updated);
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
      toast.success(`Vendor bill ${updated.vendorBill?.number ?? ''} created.`.replace('  ', ' '));
    },
  });

  if (isLoading) return <div className="p-6"><Spinner label="Loading expense claim…" /></div>;
  // A 404 here can mean "exists but is out of your scope" as well as "no such
  // record", so the copy stays non-committal about whether it exists.
  if (!exp)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Expense claim not available.')}</ErrorNote></div>;

  const color = EXPENSE_STATUS_COLORS[exp.statusCode] ?? '#a8a29e';
  const canDeleteHere = canDelete && EXPENSE_DELETABLE_STATUSES.has(exp.statusCode);
  const claimantName = exp.claimantName
    || (exp.claimantEmployeeId
      ? (lookups?.employees ?? []).find((e) => String(e.id) === String(exp.claimantEmployeeId))?.name
      : undefined);

  // A claim that is Approved or Paid has no legal manual transitions, and a user without
  // `expense:transition` sees none either — in both cases the bar renders
  // nothing, so the card would be an empty "Actions" header. Hide it unless it
  // has real content (a transition, an approval gate, a reject option, or a
  // failed transition).
  // An approved claim with no live bill (approved before bills were automatic, or its
  // bill was voided) is waiting for one.
  const needsBill = exp.statusCode === 'APPV' && (!exp.vendorBill || exp.vendorBill.statusCode === 'VOID');
  const hasTransitions = canTransition && (EXPENSE_ALLOWED_TRANSITIONS[exp.statusCode]?.length ?? 0) > 0;
  const canReject = canTransition && canRejectExpense(exp.statusCode);
  const showActions = hasTransitions || canReject || Boolean(transition.error);

  async function handleExportPdf() {
    if (!exp) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportPurchasesRecordToPdf } = await import('@/lib/purchasesPdfExport');
      await exportPurchasesRecordToPdf({
        recordType: 'expense',
        title: exp.expenseNumber || 'Expense',
        recordNumber: exp.expenseNumber,
        statusLabel: exp.status,
        issueDate: fmtDate(exp.createdAt),
        keyAmount: { label: 'Total', value: currency(exp.total) },
        counterpartyLabel: 'Claimant',
        counterpartyName: claimantName,
        notesText: exp.memo || undefined,
        sections: [
          {
            title: 'Primary Information',
            rows: [
              ['Department', exp.department || ''],
              ...(exp.rejectionReason ? [['Rejection Reason', exp.rejectionReason] as [string, string]] : []),
            ],
          },
        ],
        itemsTable: {
          head: ['#', 'Category', 'Date', 'Description', 'Amount'],
          rows: exp.items.map((line) => [
            String(line.lineNumber),
            line.categoryName || line.categoryCode || '—',
            fmtDate(line.expenseDate),
            line.description || '—',
            currency(line.amount),
          ]),
          numericFrom: 4,
        },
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
        backLabel="Expenses"
        onBack={() => navigate('/purchases/expense')}
        icon={Wallet}
        title={exp.expenseNumber || 'Expense'}
        subtitle={exp.department || undefined}
        recordNumber={exp.expenseNumber}
        statusBadge={<Badge color={color}>{exp.status}</Badge>}
        actions={(
          <SubmitForApprovalButton
            nextCodes={exp.nextStatusCodes ?? EXPENSE_ALLOWED_TRANSITIONS[exp.statusCode] ?? []}
            gated={exp.gated}
            canTransition={canTransition}
            onTransition={(code) => transition.mutate(code)}
            transitioning={transition.isPending}
          />
        )}
      />

      {exp.gated && (
        <>
          <ApprovalBanner
            approverNames={exp.approvers.filter((a) => !a.approved).map((a) => a.name)}
            canApprove={exp.canApprove}
            isOverride={exp.isOverride}
            requiredApprovals={exp.requiredApprovals}
            approvedCount={exp.approvedCount}
            callerAlreadyApproved={exp.callerAlreadyApproved}
            onApprove={() => approve.mutate()}
            approving={approve.isPending}
          />
          {approve.isError && (
            <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
              {apiErrorMessage(approve.error, 'Failed to approve expense claim.')}
            </p>
          )}
        </>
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

      <div className="flex flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">
        {/* Left column */}
        <div className="flex-1 space-y-3 min-w-0">
          {activeTab === 'overview' && (
            <>
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Claimant" value={claimantName} />
                  <ReadonlyField label="Department" value={exp.department} />
                  {exp.memo && <ReadonlyField label="Memo" value={exp.memo} full />}
                  {exp.rejectionReason && (
                    <ReadonlyField label="Rejection Reason" value={exp.rejectionReason} full />
                  )}
                </div>
              </ModernSection>
              <div className="rounded-lg border border-stone-200 bg-white p-4">
                <Total label="Total" value={exp.total} bold />
              </div>
              {needsBill && !exp.vendorBill && (
                <ModernSection title="Vendor Bill" index={1}>
                  <p className="text-xs text-stone-600">
                    This approved claim has no vendor bill yet. Use Create vendor bill to raise one; the claim is paid when it is.
                  </p>
                </ModernSection>
              )}
              {exp.vendorBill && (
                <ModernSection title="Vendor Bill" index={1}>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
                    <Link
                      to={`/purchases/vendor_bill/${exp.vendorBill.id}`}
                      aria-label={`Open vendor bill ${exp.vendorBill.number}`}
                      className="font-mono font-semibold text-stone-900 hover:text-accent-foreground"
                    >
                      {exp.vendorBill.number || 'Vendor bill'}
                    </Link>
                    <Badge color={VB_STATUS_COLORS[exp.vendorBill.statusCode] ?? '#a8a29e'}>{exp.vendorBill.status}</Badge>
                    {exp.vendorBill.statusCode === 'VOID' ? (
                      <span>This bill was voided, so the claim is waiting for a new one. Use Create vendor bill.</span>
                    ) : exp.statusCode !== 'PAID' && (
                      <span>
                        This claim is paid when its vendor bill is paid. Approve and pay the bill from there.
                      </span>
                    )}
                  </div>
                </ModernSection>
              )}
            </>
          )}

          {activeTab === 'items' && (
            <div className="overflow-x-auto modal-scrollbar rounded-lg border border-stone-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200">
                  <tr className="divide-x divide-stone-200">
                    {[
                      { label: '#' },
                      { label: 'Category' },
                      { label: 'Date' },
                      { label: 'Description' },
                      { label: 'Amount', right: true },
                    ].map((h) => (
                      <th key={h.label} className={cn('px-3 py-2.5 text-2xs font-semibold uppercase tracking-wide text-stone-500 whitespace-nowrap', h.right && 'text-right')}>{h.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {exp.items.map((line) => (
                    <tr key={line.id} className="hover:bg-stone-50/50 divide-x divide-stone-100">
                      <td className="px-3 py-2.5 text-stone-500 tabular-nums">{line.lineNumber}</td>
                      <td className="px-3 py-2.5 font-medium text-stone-800">
                        {line.categoryName || line.categoryCode || <span className="text-stone-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-stone-500 whitespace-nowrap">{fmtDate(line.expenseDate)}</td>
                      <td className="px-3 py-2.5 text-stone-500 max-w-[220px] truncate">{line.description || '—'}</td>
                      <td className="px-3 py-2.5 tabular-nums text-right text-stone-800 font-semibold">{currency(line.amount)}</td>
                    </tr>
                  ))}
                  {exp.items.length === 0 && (
                    <tr><td colSpan={5} className="py-8 text-center text-stone-500">No expense lines.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'audit' && <ExpenseAuditTab expenseId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Expense Details">
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              {needsBill && canCreateBill && (
                <button
                  type="button"
                  onClick={() => createBill.mutate()}
                  disabled={createBill.isPending}
                  aria-label="Create a vendor bill for this expense claim"
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs font-semibold text-stone-800 w-full transition-colors text-left disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {createBill.isPending ? <Loader2 className="size-4 text-stone-400 shrink-0 animate-spin" /> : <FilePlus className="size-4 text-stone-500 shrink-0" />}
                  {createBill.isPending ? 'Creating bill…' : 'Create vendor bill'}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(`/purchases/expense/${id}/edit`, { state: { initialTab: 'files' } })}
                aria-label="Upload a file to this expense claim"
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              {canEdit && exp.statusCode === 'DRFT' && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/expense/${id}/edit`)}
                  aria-label="Edit this expense claim"
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit expense
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="expense" addPath="/purchases/expense/new" sourceId={id} />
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
            {createBill.error && (
              <p role="alert" className="text-2xs text-destructive">{apiErrorMessage(createBill.error, 'Failed to create the vendor bill.')}</p>
            )}
          </div>

          {showActions && (
            <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
              <p className="text-xs font-semibold text-stone-500">Actions</p>
              <ExpenseStatusControl
                order={{ statusCode: exp.statusCode, approvalStatus: exp.approvalStatus, gated: exp.gated, nextStatusCodes: exp.nextStatusCodes }}
                onChange={(toCode) => transition.mutate(toCode)}
                disabled={transition.isPending}
                variant="pill"
              />
              {canReject && (
                <RejectExpenseDialog
                  expenseId={id}
                  onRejected={(updated) => {
                    queryClient.setQueryData(['expense', id], updated);
                    queryClient.invalidateQueries({ queryKey: ['expenses'] });
                  }}
                />
              )}
              {transition.error && (
                <p role="alert" className="text-2xs text-destructive">{apiErrorMessage(transition.error, 'Failed to change status.')}</p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-2 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-1 text-xs">
              <span className="text-stone-500">Status</span>
              <Badge color={color}>{exp.status}</Badge>
            </div>
            <div className="flex justify-between items-center py-1 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(exp.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-1 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(exp.updatedAt)}</span>
            </div>
          </div>

          {canDeleteHere && (
            <DangerZoneCard>
              <DeleteExpenseDialog
                expenseId={id}
                label={`Expense ${exp.expenseNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['expenses'] });
                  navigate('/purchases/expense');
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
