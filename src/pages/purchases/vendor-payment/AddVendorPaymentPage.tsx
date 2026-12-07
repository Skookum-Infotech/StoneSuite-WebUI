import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet, AlertCircle, Loader2, Save, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { vendorPaymentService } from '@/services/vendorPaymentService';
import { vendorBillService } from '@/services/vendorBillService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { fieldCls } from '@/components/crm/formUtils';
import { ModernSection, FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { type EditableFilesPanelHandle } from '@/components/crm/CrmSubTabsPanel';
import { type VendorRef } from '@/pages/purchases/purchase-order/components/VendorPicker';
import { defaultCurrencyId } from '@/lib/lookupDefaults';
import { VendorPaymentFormBody } from './components/VendorPaymentFormBody';
import { VendorBillPicker, type VendorBillRef } from './components/VendorBillPicker';
import { useRecordCreateReturn } from '@/hooks/useRecordCreateReturn';
import { useScrollToError } from '@/hooks/useScrollToError';
import {
  PRIMARY_INFO_FIELDS, vendorPaymentDefaults, toCreatePayload, fromSourceBill, PAGE_TABS, type PageTab,
} from '@/lib/vendorPaymentForm';
import type { VendorPaymentApplicationInput } from '@/types/vendorPayment';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

function currency(n: number): string {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

/** Unsaved form state carried across a "Create Vendor" round trip. */
interface VendorPaymentDraft {
  activeTab: PageTab;
  data: Record<string, unknown>;
  vendor: VendorRef | null;
  customFieldValues: Record<string, unknown>;
  applications: VendorPaymentApplicationInput[];
  appliedBillNumbers: Record<string, string>;
}

export default function AddVendorPaymentPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // "Record Payment" on a vendor bill lands here with ?fromBill=<bill uuid>.
  const fromBillId = searchParams.get('fromBill') ?? '';
  const returnPath = fromBillId ? `/purchases/vendor_bill/${encodeURIComponent(fromBillId)}` : '/purchases/vendor_payment';
  const queryClient = useQueryClient();
  const panelRef = useRef<EditableFilesPanelHandle>(null);
  const vendorReturn = useRecordCreateReturn<VendorPaymentDraft, VendorRef>(
    'vendor', '/purchases/vendor/new', { resource: 'vendor', action: 'create' },
  );
  const restored = vendorReturn.restored;

  const [activeTab, setActiveTab] = useState<PageTab>(restored?.activeTab ?? PAGE_TABS[0].key);
  const [data, setData] = useState<Record<string, unknown>>(() => restored?.data ?? vendorPaymentDefaults());
  const [vendor, setVendor] = useState<VendorRef | null>(restored?.vendor ?? null);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, unknown>>(restored?.customFieldValues ?? {});

  const [applications, setApplications] = useState<VendorPaymentApplicationInput[]>(restored?.applications ?? []);
  const [appliedBillNumbers, setAppliedBillNumbers] = useState<Record<string, string>>(restored?.appliedBillNumbers ?? {});
  const [pendingBill, setPendingBill] = useState<VendorBillRef | null>(null);
  const [pendingAmount, setPendingAmount] = useState('');

  // Applies the vendor created via the round trip exactly as if it had been
  // picked from the list.
  useEffect(() => {
    if (vendorReturn.createdRef) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVendor(vendorReturn.createdRef);
      vendorReturn.consumeCreated();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorReturn.createdRef]);

  const { data: sourceBill, isLoading: sourceBillLoading, error: sourceBillError } = useQuery({
    queryKey: ['vendor-bill', fromBillId],
    queryFn: () => vendorBillService.getVendorBill(fromBillId),
    enabled: Boolean(fromBillId),
  });
  const billPrefill = useMemo(() => (sourceBill ? fromSourceBill(sourceBill) : null), [sourceBill]);
  const sourceBillUnavailable = Boolean(fromBillId && !sourceBillLoading && !sourceBillError && !billPrefill);

  // Seeds the form once from the source bill, unless a "Create Vendor" round
  // trip already restored the user's own draft.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!billPrefill || prefilled.current || restored) return;
    prefilled.current = true;
    setData(billPrefill.data);
    setVendor(billPrefill.vendor);
    setApplications([billPrefill.application]);
    setAppliedBillNumbers({ [billPrefill.application.vendorBillUuid]: billPrefill.billNumber });
  }, [billPrefill, restored]);

  const set = useCallback((key: string, value: unknown) => setData((d) => ({ ...d, [key]: value })), []);
  const setCustomField = useCallback(
    (key: string, value: unknown) => setCustomFieldValues((v) => ({ ...v, [key]: value })),
    [],
  );

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  // New vendor payments default to USD once the lookups load — derived
  // rather than copied into state, so it never clobbers a value the user
  // already set.
  const formData = useMemo(() => {
    if (!lookups) return data;
    return { ...data, currency_id: data.currency_id || defaultCurrencyId(lookups.currencies) };
  }, [data, lookups]);

  const guard = useUnsavedChangesGuard({ data, vendor, customFieldValues, applications }, true, vendorReturn.isRestored);

  // Shared with the return-trip hook — it may stash and restore this.
  const { startCreate: startCreateVendor } = vendorReturn.provide(
    { activeTab, data, vendor, customFieldValues, applications, appliedBillNumbers },
    guard.markClean,
  );

  // Picking a bill pre-fills what's knowable: the application amount (capped at
  // the payment's not-yet-allocated amount when one is entered) and, while the
  // payment amount is still blank, the payment amount itself.
  function pickPendingBill(bill: VendorBillRef | null) {
    setPendingBill(bill);
    if (!bill) return;
    const paymentAmount = parseFloat(String(data.amount ?? ''));
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setData((d) => ({ ...d, amount: String(bill.balanceDue) }));
      setPendingAmount(String(bill.balanceDue));
      return;
    }
    const allocated = applications.reduce((sum, a) => sum + a.amount, 0);
    const remaining = Math.max(0, Math.round((paymentAmount - allocated) * 100) / 100);
    setPendingAmount(String(Math.min(remaining, bill.balanceDue)));
  }

  function addApplication() {
    if (!pendingBill) return;
    const amount = parseFloat(pendingAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setApplications((a) => [...a, { vendorBillUuid: pendingBill.id, amount }]);
    setAppliedBillNumbers((m) => ({ ...m, [pendingBill.id]: pendingBill.number }));
    setPendingBill(null);
    setPendingAmount('');
  }

  function removeApplication(vendorBillUuid: string) {
    setApplications((a) => a.filter((row) => row.vendorBillUuid !== vendorBillUuid));
    setAppliedBillNumbers((m) => {
      const next = { ...m };
      delete next[vendorBillUuid];
      return next;
    });
  }

  const createKey = useIdempotencyKey();
  const { mutate: save, isPending, error: saveError } = useMutation({
    mutationFn: () => {
      if (!vendor) throw new Error('A vendor is required.');
      const payload = { ...toCreatePayload(formData, vendor.id, customFieldValues), applications };
      // A retry of an unchanged form reuses the key, so the server returns the
      // record the first attempt made instead of creating a second one.
      return vendorPaymentService.createVendorPayment(payload, createKey.keyFor(JSON.stringify(payload)));
    },
    onSuccess: async (payment) => {
      createKey.reset();
      toast.success('Vendor payment created.');
      queryClient.invalidateQueries({ queryKey: ['vendor-payments'] });
      if (panelRef.current?.hasStagedFiles()) {
        try { await panelRef.current.uploadStagedTo(payment.id); } catch { /* non-fatal */ }
      }
      guard.markClean();
      if (fromBillId) queryClient.invalidateQueries({ queryKey: ['vendor-bill', fromBillId] });
      queryClient.invalidateQueries({ queryKey: ['vendor-bill-payments'] });
      navigate(returnPath);
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(saveError);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-col flex-1 min-h-0">
        <CrmPageHeader
          backLabel={fromBillId ? 'Vendor Bill' : 'Vendor Payments'}
          onBack={() => navigate(returnPath)}
          icon={Wallet}
          title="New Vendor Payment"
          subtitle="Fields marked * are required."
          actions={(
            <button type="submit" disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {isPending ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
              {isPending ? 'Saving…' : 'Save Vendor Payment'}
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
              {apiErrorMessage(saveError, 'Failed to save vendor payment.')}
            </p>
          </div>
        )}

        {fromBillId && sourceBillLoading && (
          <div role="status" className="flex shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-5 py-2 text-xs text-stone-600">
            <Loader2 className="size-3.5 animate-spin" /> Loading source vendor bill…
          </div>
        )}
        {fromBillId && (sourceBillError || sourceBillUnavailable) && (
          <p role="alert" className="shrink-0 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-800">
            {sourceBillError
              ? apiErrorMessage(sourceBillError, 'Failed to load the source vendor bill.')
              : 'That vendor bill is not payable right now (it must be approved with a balance due), so nothing was prefilled.'}
          </p>
        )}

        <VendorPaymentFormBody
          shell={{ activeTab, setActiveTab }}
          form={{
            fields: PRIMARY_INFO_FIELDS, data: formData, set, lookups,
            customFieldValues, setCustomField,
          }}
          vendor={{ value: vendor, onChange: setVendor, onCreateNew: startCreateVendor }}
          filesPanelRef={panelRef}
        >
          <ModernSection title="Apply to Bills (optional)" index={2}>
            <div className="space-y-3">
              {applications.length > 0 && (
                <div className="space-y-1.5">
                  {applications.map((app) => (
                    <div key={app.vendorBillUuid} className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs">
                      <span className="font-medium text-stone-700">{appliedBillNumbers[app.vendorBillUuid]}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-stone-600">{currency(app.amount)}</span>
                        <button
                          type="button"
                          onClick={() => removeApplication(app.vendorBillUuid)}
                          aria-label={`Remove application to ${appliedBillNumbers[app.vendorBillUuid]}`}
                          className="rounded p-0.5 text-stone-500 hover:bg-stone-200 hover:text-stone-600 transition-colors"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <VendorBillPicker
                    vendor={vendor}
                    value={pendingBill}
                    onChange={pickPendingBill}
                    excludeIds={applications.map((a) => a.vendorBillUuid)}
                  />
                </div>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={pendingAmount}
                  onChange={(e) => setPendingAmount(e.target.value)}
                  placeholder="Amount"
                  aria-label="Application amount"
                  className={`${fieldCls} sm:w-32`}
                />
                <button
                  type="button"
                  onClick={addApplication}
                  disabled={!pendingBill || !(parseFloat(pendingAmount) > 0)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Plus className="size-3.5" />
                  Add
                </button>
              </div>

              <p className="text-2xs text-stone-500">
                {vendor
                  ? 'Only this vendor’s approved bills with a balance due can be paid. Each application is recorded after the payment itself saves — if one is rejected, the payment still exists and can be applied again from its detail page.'
                  : 'Select a vendor above to apply this payment to their bills.'}
              </p>
            </div>
          </ModernSection>
        </VendorPaymentFormBody>

        <FormActionBar
          onCancel={() => navigate(returnPath)}
          isPending={isPending}
          submitLabel="Save Vendor Payment"
        />
      </form>
    </div>
  );
}
