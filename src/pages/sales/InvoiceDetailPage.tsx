import { useState, useEffect } from 'react';
import { AddressGeoLine } from '@/components/tenant/AddressGeoLine';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Receipt, Upload, Pencil, FileDown, Loader2, Send, ShoppingCart, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { invoiceService } from '@/services/invoiceService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { ModernSection } from '@/components/crm/FormPrimitives';
import { readonlyCls, fieldLabelCls } from '@/components/crm/formUtils';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { QuickBooksSyncBadge } from '@/components/tenant/QuickBooksSyncBadge';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { RecordCommunicationTab } from '@/components/tenant/RecordCommunicationTab';
import { SendToCustomerDialog } from '@/components/tenant/SendToCustomerDialog';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { KitLineRows } from '@/components/inventory/KitLineRows';
import { unitLabel } from '@/lib/unitLabels';
import { LineSizeViewCells } from '@/components/inventory/LineSizeCells';
import { SALES_SIZE_COLS } from '@/lib/lineThickness';
import { INVOICE_PAYABLE_STATUSES, INVOICE_STATUS_COLORS, INVOICE_STATUS_CODES, canResendInvoice, canSendInvoice, invoiceNextCodes, needsApproval, validateForSend } from '@/lib/invoiceForm';
import { statusToastLabel } from '@/lib/statusToast';
import { InvoiceAuditTab } from './components/InvoiceAuditTab';
import { DeleteInvoiceDialog } from './components/DeleteInvoiceDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { DocumentSendHistory } from '@/components/tenant/DocumentSendHistory';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SalesDetailSidebar } from './components/SalesDetailSidebar';
import { AmountsStrip } from './components/AmountsStrip';
import { InvoiceStatusControl } from './components/InvoiceStatusControl';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { InvoicePayOnlineCard } from './components/InvoicePayOnlineCard';
import { formatDateValue } from '@/lib/dateUtils';
import { formatMoney, currencyCodeFor } from '@/lib/formatMoney';
import { CustomerLink } from '@/components/crm/CustomerLink';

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

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

const SENT_STATUS_CODE = 'SENT';

export default function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendErrors, setSendErrors] = useState<string[]>([]);
  const [sendSuccess, setSendSuccess] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('invoice', 'update');
  const canDelete = permissionsLoading || hasPermission('invoice', 'delete');
  const canTransition = permissionsLoading || hasPermission('invoice', 'transition');
  const canRecordPayment = !permissionsLoading
    && hasPermission('invoice', 'update')
    && hasPermission('payment', 'create');

  const { data: invoice, isLoading, error } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => invoiceService.getInvoice(id),
    enabled: Boolean(id),
    refetchInterval: DETAIL_POLL_MS,
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
  });

  const currencyCode = currencyCodeFor(lookups, invoice?.currencyId);
  const currency = (n: number | undefined) => formatMoney(n, currencyCode);

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (invoice?.invoiceNumber) {
      setLabel(id, invoice.invoiceNumber);
      return () => clearLabel(id);
    }
  }, [id, invoice?.invoiceNumber, setLabel, clearLabel]);

  // Inline status change from the sidebar's Status row — mirrors the Edit
  // page's transition mutation.
  const transition = useMutation({
    mutationFn: (toStatusCode: string) => invoiceService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // invoice/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(INVOICE_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  const approve = useMutation({
    mutationFn: () => invoiceService.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['invoice', id] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading invoice…" /></div>;
  if (!invoice)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load invoice.')}</ErrorNote></div>;

  const color = INVOICE_STATUS_COLORS[invoice.status] ?? '#a8a29e';
  const payOnline = {
    invoiceId: id,
    statusCode: invoice.statusCode,
    canCreate: !permissionsLoading && canEdit,
    amountDue: currency(invoice.balanceDue),
  };

  async function handleExportPdf() {
    if (!invoice) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { downloadServerDocPdf } = await import('@/lib/serverDocPdf');
      await downloadServerDocPdf({ recordId: id, docType: 'invoice', recordNumber: invoice.invoiceNumber });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, 'Failed to export PDF.'));
    } finally {
      setExportingPdf(false);
    }
  }

  function handleSendClick() {
    if (!invoice) return;
    setSendSuccess(undefined);
    const errors = validateForSend(invoice);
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
        backLabel="Invoices"
        onBack={() => navigate('/sales/invoice')}
        icon={Receipt}
        title={invoice.invoiceNumber || 'Invoice'}
        subtitle={invoice.customer.name}
        recordNumber={invoice.invoiceNumber}
        statusBadge={(
          <>
            <Badge color={color}>{invoice.status}</Badge>
            <QuickBooksSyncBadge entityType="invoice" recordId={id} />
          </>
        )}
        actions={(
          <>
            <SubmitForApprovalButton
              nextCodes={invoiceNextCodes(invoice)}
              gated={needsApproval(invoice)}
              canTransition={canTransition}
              onTransition={(code) => transition.mutate(code)}
              transitioning={transition.isPending}
            />
            {/* Emailing the invoice is what makes it Sent, so the button only
                appears once that move is legal — a Draft invoice still owes
                its approval sign-off, and sending it there would hand the
                document to the customer behind the gate and leave the record
                stuck in Draft. */}
            {canEdit && canSendInvoice(invoice) && (
              <button
                type="button"
                onClick={handleSendClick}
                aria-label="Send invoice to customer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
              >
                <Send className="size-3.5" />
                Send to Customer
              </button>
            )}
            {canRecordPayment && INVOICE_PAYABLE_STATUSES.has(invoice.statusCode) && (
              <button
                type="button"
                onClick={() => navigate(`/sales/payment/new?fromInvoice=${encodeURIComponent(id)}`)}
                aria-label={`Record payment for invoice ${invoice.invoiceNumber}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
              >
                <DollarSign className="size-3.5" />
                Record payment
              </button>
            )}
          </>
        )}
      />

      {sendErrors.length > 0 && (
        <div role="alert" className="space-y-0.5 border-b border-stone-200 bg-white px-5 py-2 3xl:px-12 4xl:px-16">
          {sendErrors.map((e) => (
            <p key={e} className="text-2xs text-destructive">{e}</p>
          ))}
        </div>
      )}
      {sendSuccess && (
        <p role="status" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-emerald-600 3xl:px-12 4xl:px-16">{sendSuccess}</p>
      )}

      <RecordApprovalBanner
        record={invoice}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'invoice', run: (reason) => invoiceService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {invoice.gated && approve.isError && (
        <p role="alert" className="px-5 py-1.5 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve invoice.')}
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

      {/* Narrow screens tuck the sidebar away, so what is owed shows here instead. */}
      <div className="px-4 pt-4 empty:hidden sm:px-5 lg:hidden">
        <InvoicePayOnlineCard {...payOnline} />
      </div>

      <div className="flex flex-1 flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">
        {/* Left column */}
        {/* The Communication tab fills the column, so its reply box can sit at the
            bottom of the screen even when the conversation is empty. */}
        <div className={cn('flex-1 space-y-3 min-w-0', activeTab === 'communication' && 'flex flex-col')}>
          {activeTab === 'overview' && (
            <>
              <AmountsStrip
                currencyCode={currencyCode}
                items={[
                  { label: 'Subtotal', value: invoice.subtotal },
                  { label: 'Discount', value: invoice.discountTotal },
                  { label: 'Tax', value: invoice.taxTotal },
                  { label: 'Grand Total', value: invoice.grandTotal, emphasis: 'strong' },
                  { label: 'Amount Paid', value: invoice.amountPaid },
                  { label: 'Balance Due', value: invoice.balanceDue, emphasis: 'key' },
                ]}
              />
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Invoice Date" value={fmtDate(invoice.invoiceDate)} />
                  <ReadonlyField label="Due Date" value={invoice.dueDate ? fmtDate(invoice.dueDate) : undefined} />
                  <ReadonlyField label="PO Number" value={invoice.poNumber} />
                  <ReadonlyField label="Reference #" value={invoice.referenceNumber} />
                  <ReadonlyField label="Sales Tax %" value={`${invoice.salesTaxPercent}%`} />
                  {invoice.currencyId && (
                    <ReadonlyField label="Currency" value={lookups?.currencies.find((c) => c.id === invoice.currencyId)?.name ?? '—'} />
                  )}
                  {invoice.paymentTermsId && (
                    <ReadonlyField label="Payment Terms" value={lookups?.paymentTerms.find((p) => p.id === invoice.paymentTermsId)?.name ?? '—'} />
                  )}
                  {invoice.priceLevelId && (
                    <ReadonlyField label="Price Level" value={lookups?.priceLevels.find((p) => p.id === invoice.priceLevelId)?.name ?? '—'} />
                  )}
                  {invoice.salesOrder && (
                    <div className="space-y-1">
                      <label className={fieldLabelCls}>Source Sales Order</label>
                      <Link
                        to={`/sales/sales_order/${invoice.salesOrder.id}`}
                        aria-label={`View sales order ${invoice.salesOrder.number}`}
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-xs font-semibold text-accent-foreground hover:bg-stone-100 transition-colors"
                      >
                        <ShoppingCart className="size-3.5" />
                        {invoice.salesOrder.number}
                      </Link>
                    </div>
                  )}
                  {invoice.memo && <ReadonlyField label="Memo" value={invoice.memo} full />}
                </div>
              </ModernSection>
              <ModernSection title="Bill To" index={1}>
                <AddressBlock addr={invoice.billing} />
              </ModernSection>
              <ModernSection title="Ship To" index={2}>
                <AddressBlock addr={invoice.shipping} />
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
                    ].map((h) => (
                      <th key={h.label} className={cn('px-3 py-2.5 text-2xs font-semibold uppercase tracking-wide text-stone-500 whitespace-nowrap', h.right && 'text-right')}>{h.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  <KitLineRows lines={invoice.items} colSpan={13} renderRow={(line, kitCls) => (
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
                    </tr>
                  )} />
                  {invoice.items.length === 0 && (
                    <tr><td colSpan={13} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'communication' && <RecordCommunicationTab recordId={id} audience="customer" canReply={canEdit} />}
          {activeTab === 'audit' && <InvoiceAuditTab invoiceId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={!canEdit} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Invoice Details">
          <InvoicePayOnlineCard {...payOnline}>
            <WorkflowCard module="invoice" statusCode={invoice.statusCode} statusLabel={invoice.status} workflow={invoice.workflow} links={{ salesOrderId: invoice.salesOrder?.id }} />
          </InvoicePayOnlineCard>
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/invoice/${id}/edit`, { state: { initialTab: 'files' } })}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Upload className="size-4 text-stone-400 shrink-0" />
                  Upload file
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/invoice/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit invoice
                </button>
              )}
              {/* A resend, not a second ungated way to send: only offered once
                  the customer already holds the invoice. */}
              {canEdit && canResendInvoice(invoice) && (
                <button
                  type="button"
                  onClick={handleSendClick}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                  aria-label="Resend invoice email to customer"
                >
                  <Send className="size-4 text-stone-400 shrink-0" />
                  Resend to Customer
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
          </div>

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <InvoiceStatusControl
                invoice={invoice}
                onChange={(code) => transition.mutate(code)}
                disabled={transition.isPending}
                variant="pill"
              />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Customer</span>
              <CustomerLink id={invoice.customer.id} name={invoice.customer.name} className="text-stone-700 truncate max-w-[140px] hover:text-accent-foreground hover:underline" />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(invoice.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(invoice.updatedAt)}</span>
            </div>
          </div>

          <DocumentSendHistory recordId={id} />

          {canDelete && (
            <DangerZoneCard>
              <DeleteInvoiceDialog
                invoiceId={id}
                label={`Invoice ${invoice.invoiceNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['invoices'] });
                  navigate('/sales/invoice');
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
        recipientEmail={invoice.billing.email ?? ''}
        label={`Invoice ${invoice.invoiceNumber}`}
        onSent={(result) => {
          setSendSuccess(
            result.sentTo.length ? `Sent to ${result.sentTo.join(', ')}.` : 'Send completed, but no recipients were found.',
          );
          // Sending is what makes the invoice "Sent": move it there when that is a legal next step.
          if (invoiceNextCodes(invoice).includes(SENT_STATUS_CODE)) transition.mutate(SENT_STATUS_CODE);
        }}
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
