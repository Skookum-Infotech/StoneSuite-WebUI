import { useState, useEffect } from 'react';
import { AddressGeoLine } from '@/components/tenant/AddressGeoLine';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { FileText, Upload, Pencil, FileSpreadsheet, ArrowRightLeft, Loader2, FileDown, Send } from 'lucide-react';
import { CopyQuickAction } from '@/components/tenant/CopyQuickAction';
import { toast } from 'sonner';
import { quoteService } from '@/services/quoteService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { RecordApprovalBanner } from '@/components/tenant/RecordApprovalBanner';
import { RecordCommunicationTab } from '@/components/tenant/RecordCommunicationTab';
import { SendToCustomerDialog } from '@/components/tenant/SendToCustomerDialog';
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
import { QUOTE_STATUS_COLORS, QUOTE_STATUS_CODES, QUOTE_CONVERTIBLE_STATUSES, canResendQuote, canSendQuote, needsApproval, quoteNextCodes, validateForSend } from '@/lib/quoteForm';
import { SubmitForApprovalButton } from '@/components/tenant/SubmitForApprovalButton';
import { statusToastLabel } from '@/lib/statusToast';
import { itemsShortLabel, uncoveredShortages } from '@/lib/stockShortage';
import { QuoteAuditTab } from './components/QuoteAuditTab';
import { DeleteQuoteDialog } from './components/DeleteQuoteDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { DocumentSendHistory } from '@/components/tenant/DocumentSendHistory';
import { WorkflowCard } from '@/components/tenant/WorkflowCard';
import { SalesDetailSidebar } from './components/SalesDetailSidebar';
import { AmountsStrip } from './components/AmountsStrip';
import { QuoteStatusControl } from './components/QuoteStatusControl';
import { formatDateValue } from '@/lib/dateUtils';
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

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

const SENT_STATUS_CODE = 'SENT';

export default function QuoteDetailPage() {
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
  const canEdit = permissionsLoading || hasPermission('quote', 'update');
  const canTransition = permissionsLoading || hasPermission('quote', 'transition');
  const canDelete = permissionsLoading || hasPermission('quote', 'delete');
  const canCopy = permissionsLoading || hasPermission('quote', 'create');
  // Convert targets a new Sales Order, so gate on the Sales Order module's
  // create permission (backend checks source quote:read + target sales_order:create).
  const canConvert = permissionsLoading || hasPermission('sales_order', 'create');

  const { data: quote, isLoading, error } = useQuery({
    queryKey: ['quote', id],
    queryFn: () => quoteService.getQuote(id),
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
    if (quote?.quoteNumber) {
      setLabel(id, quote.quoteNumber);
      return () => clearLabel(id);
    }
  }, [id, quote?.quoteNumber, setLabel, clearLabel]);

  // created: false just means a Sales Order already exists for this quote
  // (idempotent replay) — either way, navigate to it.
  const convert = useMutation({
    mutationFn: () => quoteService.convertToSalesOrder(id),
    // Short stock never stops the conversion; the order opens with its
    // "items short" banner, and this toast says so straight away.
    onSuccess: ({ salesOrder, stockShortages: all }) => {
      const stockShortages = uncoveredShortages(all);
      if (stockShortages.length > 0) {
        toast.warning(`${quote?.quoteNumber || 'Quote'} converted to ${salesOrder.salesOrderNumber || 'a sales order'}. ${itemsShortLabel(stockShortages)} in inventory: delivery may be delayed.`);
      }
      navigate(`/sales/sales_order/${salesOrder.id}`);
    },
  });

  // Inline status change from the sidebar's Status row — mirrors the Edit
  // page's transition mutation.
  const transition = useMutation({
    mutationFn: (toStatusCode: string) => quoteService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['quote', id] });
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      // Label the actual resulting status, not the one requested -- a move
      // onto an unconfigured approval gate auto-skips server-side (see
      // quote/store_transition.go), so the two can differ.
      toast.success(`Moved to ${statusToastLabel(QUOTE_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  // Records this user's sign-off (AD-8) — shown via the banner only while
  // quote.approvalStatus === 'pending'. A non-approver who tries anyway gets
  // ApprovalBanner's own "not authorized" dialog; the backend still enforces
  // this regardless (403 ErrNotApprover).
  const approve = useMutation({
    mutationFn: () => quoteService.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quote', id] });
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      toast.success('Approved.');
    },
  });

  // An approver rejected it. The POST response carries no approval overlay, so refetch
  // to show the rejection banner and drop it from the list's pending view.
  const handleRejected = () => {
    queryClient.invalidateQueries({ queryKey: ['quote', id] });
    queryClient.invalidateQueries({ queryKey: ['quotes'] });
    toast.success('Rejected — sent back to Draft.');
  };

  if (isLoading) return <div className="p-6"><Spinner label="Loading quote…" /></div>;
  if (!quote)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load quote.')}</ErrorNote></div>;

  const color = QUOTE_STATUS_COLORS[quote.status] ?? '#a8a29e';

  async function handleExportPdf() {
    if (!quote) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { downloadServerDocPdf } = await import('@/lib/serverDocPdf');
      await downloadServerDocPdf({ recordId: id, docType: 'quote', recordNumber: quote.quoteNumber });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, 'Failed to export PDF.'));
    } finally {
      setExportingPdf(false);
    }
  }

  function handleSendClick() {
    if (!quote) return;
    setSendSuccess(undefined);
    const errors = validateForSend(quote);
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
        backLabel="Quotes"
        onBack={() => navigate('/sales/quote')}
        icon={FileText}
        title={quote.quoteNumber || 'Quote'}
        subtitle={quote.customer.name}
        recordNumber={quote.quoteNumber}
        statusBadge={<Badge color={color}>{quote.status}</Badge>}
        actions={(
          <>
            <SubmitForApprovalButton
              nextCodes={quoteNextCodes(quote)}
              gated={needsApproval(quote)}
              canTransition={canTransition}
              onTransition={(code) => transition.mutate(code)}
              transitioning={transition.isPending}
            />
            {/* Emailing the quote is what makes it Sent, so the button only
                appears once that move is legal: a Draft still owes its approval
                sign-off, and sending it there would hand the document to the
                customer behind the gate and leave the record stuck in Draft. */}
            {canEdit && canSendQuote(quote) && (
              <button
                type="button"
                onClick={handleSendClick}
                aria-label="Send quote to customer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50"
              >
                <Send className="size-3.5" />
                Send to Customer
              </button>
            )}
            {canConvert && QUOTE_CONVERTIBLE_STATUSES.has(quote.statusCode) && (
              <button
                type="button"
                onClick={() => convert.mutate()}
                disabled={convert.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50 disabled:opacity-50"
              >
                {convert.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRightLeft className="size-3.5" />}
                Convert to Sales Order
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

      {convert.isError && (
        <p role="alert" className="border-b border-stone-200 bg-white px-5 py-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(convert.error, 'Failed to convert quote.')}
        </p>
      )}

      <RecordApprovalBanner
        record={quote}
        onApprove={() => approve.mutate()}
        approving={approve.isPending}
        reject={{ noun: 'quote', run: (reason) => quoteService.reject(id, reason), onRejected: handleRejected }}
        resubmitVia="submit"
      />
      {quote.gated && approve.isError && (
        <p role="alert" className="border-b border-amber-200 bg-amber-50 px-5 pb-2 text-2xs text-destructive 3xl:px-12 4xl:px-16">
          {apiErrorMessage(approve.error, 'Failed to approve quote.')}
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
              <AmountsStrip
                items={[
                  { label: 'Subtotal', value: quote.subtotal },
                  { label: 'Discount', value: quote.discountTotal },
                  { label: 'Tax', value: quote.taxTotal },
                  { label: 'Grand Total', value: quote.grandTotal, emphasis: 'key' },
                ]}
              />
              <ModernSection title="Primary Information" index={0}>
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadonlyField label="Quote Date" value={fmtDate(quote.quoteDate)} />
                  <ReadonlyField label="Valid Until" value={quote.validUntil ? fmtDate(quote.validUntil) : undefined} />
                  <ReadonlyField label="PO Number" value={quote.poNumber} />
                  <ReadonlyField label="Reference #" value={quote.referenceNumber} />
                  <ReadonlyField label="Sales Tax %" value={`${quote.salesTaxPercent}%`} />
                  {quote.currencyId && (
                    <ReadonlyField label="Currency" value={lookups?.currencies.find((c) => c.id === quote.currencyId)?.name ?? '—'} />
                  )}
                  {quote.paymentTermsId && (
                    <ReadonlyField label="Payment Terms" value={lookups?.paymentTerms.find((p) => p.id === quote.paymentTermsId)?.name ?? '—'} />
                  )}
                  {quote.priceLevelId && (
                    <ReadonlyField label="Price Level" value={lookups?.priceLevels.find((p) => p.id === quote.priceLevelId)?.name ?? '—'} />
                  )}
                  {quote.estimate && (
                    <div className="space-y-1">
                      <label className={fieldLabelCls}>Source Estimate</label>
                      <Link
                        to={`/sales/estimate/${quote.estimate.id}`}
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-xs font-semibold text-accent-foreground hover:bg-stone-100 transition-colors"
                      >
                        <FileSpreadsheet className="size-3.5" />
                        {quote.estimate.number}
                      </Link>
                    </div>
                  )}
                  {quote.memo && <ReadonlyField label="Memo" value={quote.memo} full />}
                </div>
              </ModernSection>
              <ModernSection title="Bill To" index={1}>
                <AddressBlock addr={quote.billing} />
              </ModernSection>
              <ModernSection title="Ship To" index={2}>
                <AddressBlock addr={quote.shipping} />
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
                  <KitLineRows lines={quote.items} colSpan={14} renderRow={(line, kitCls) => (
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
                  {quote.items.length === 0 && (
                    <tr><td colSpan={14} className="py-8 text-center text-stone-500">No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'communication' && <RecordCommunicationTab recordId={id} audience="customer" canReply={canEdit} />}
          {activeTab === 'audit' && <QuoteAuditTab quoteId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <SalesDetailSidebar label="Quote Details">
          <WorkflowCard module="quote" statusCode={quote.statusCode} statusLabel={quote.status} workflow={quote.workflow} />
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/sales/quote/${id}/edit`, { state: { initialTab: 'files' } })}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/quote/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit quote
                </button>
              )}
              {/* A resend, not a second ungated way to send: only offered once
                  the customer already holds the quote. */}
              {canEdit && canResendQuote(quote) && (
                <button
                  type="button"
                  onClick={handleSendClick}
                  aria-label="Resend quote email to customer"
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Send className="size-4 text-stone-400 shrink-0" />
                  Resend to Customer
                </button>
              )}
              {canCopy && (
                <CopyQuickAction recordLabel="quote" addPath="/sales/quote/new" sourceId={id} />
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
              <QuoteStatusControl
                quote={quote}
                onChange={(code) => transition.mutate(code)}
                disabled={transition.isPending}
                variant="pill"
              />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Customer</span>
              <CustomerLink id={quote.customer.id} name={quote.customer.name} className="text-stone-700 truncate max-w-[140px] hover:text-accent-foreground hover:underline" />
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(quote.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(quote.updatedAt)}</span>
            </div>
          </div>

          <DocumentSendHistory recordId={id} />

          {canDelete && (
            <DangerZoneCard>
              <DeleteQuoteDialog
                quoteId={id}
                label={`Quote ${quote.quoteNumber}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['quotes'] });
                  navigate('/sales/quote');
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
        recipientEmail={quote.billing.email ?? ''}
        label={`Quote ${quote.quoteNumber}`}
        onSent={(result) => {
          setSendSuccess(
            result.sentTo.length ? `Sent to ${result.sentTo.join(', ')}.` : 'Send completed, but no recipients were found.',
          );
          // Sending is what makes the quote "Sent": move it there when that is a legal next step.
          if (quoteNextCodes(quote).includes(SENT_STATUS_CODE)) transition.mutate(SENT_STATUS_CODE);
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
