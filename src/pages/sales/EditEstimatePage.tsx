import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, AlertCircle, Loader2, Save, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { estimateService } from '@/services/estimateService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useEditVersion } from '@/hooks/useEditVersion';
import { saveErrorMessage } from '@/lib/versionConflict';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { EstimateFormBody } from './components/EstimateFormBody';
import { EstimateStatusControl } from './components/EstimateStatusControl';
import type { CustomerRef } from './components/CustomerPicker';
import { shipSameAsBillFields } from '@/lib/shipToDefaults';
import {
  fromEstimate, toCreatePayload, PAGE_TABS, BILL_TO_FIELDS, SHIP_TO_FIELDS, type PageTab,
  type EstimateLineItem, ESTIMATE_TERMINAL_STATUSES, ESTIMATE_STATUS_CODES,
} from '@/lib/estimateForm';
import { firstInvalidPhoneLabel } from '@/lib/phoneValidation';
import { statusToastLabel } from '@/lib/statusToast';
import { InventoryItemReturnContext, useInventoryItemReturn } from '@/hooks/useInventoryItemReturn';
import { useScrollToError } from '@/hooks/useScrollToError';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';

// Stable reference so `lineItems`'s fallback doesn't create a new array
// identity every render (which would defeat the totals useMemo below).
const EMPTY_ITEMS: EstimateLineItem[] = [];

/** Unsaved edits carried across an "Add to Inventory" round trip. Status is
 *  excluded — a transition is saved the moment it's picked. */
interface EstimateEditDraft {
  editVersion?: number;
  activeTab: PageTab;
  localData: Record<string, unknown> | null;
  localLineItems: EstimateLineItem[] | null;
  localCustomer: CustomerRef | null;
  localCustomFields: Record<string, unknown> | null;
}

export default function EditEstimatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inventoryReturn = useInventoryItemReturn<EstimateEditDraft>();
  const restored = inventoryReturn.restored;

  const [activeTab, setActiveTab] = useState<PageTab>(restored?.activeTab ?? PAGE_TABS[0].key);

  const [localData, setLocalData] = useState<Record<string, unknown> | null>(restored?.localData ?? null);
  const [localLineItems, setLocalLineItems] = useState<EstimateLineItem[] | null>(restored?.localLineItems ?? null);
  const [localCustomer, setLocalCustomer] = useState<CustomerRef | null>(restored?.localCustomer ?? null);
  const [localStatusCode, setLocalStatusCode] = useState<string | null>(null);
  const [localCustomFields, setLocalCustomFields] = useState<Record<string, unknown> | null>(restored?.localCustomFields ?? null);

  const { data: estimate, isLoading, error: loadError } = useQuery({
    queryKey: ['estimate', id],
    queryFn: () => estimateService.getEstimate(id),
    enabled: Boolean(id),
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (estimate?.estimateNumber) {
      setLabel(id, estimate.estimateNumber);
      return () => clearLabel(id);
    }
  }, [id, estimate?.estimateNumber, setLabel, clearLabel]);

  const mapped = useMemo(() => (estimate ? fromEstimate(estimate) : null), [estimate]);
  const data = localData ?? mapped?.data ?? {};
  const lineItems = localLineItems ?? mapped?.lineItems ?? EMPTY_ITEMS;
  const customer = localCustomer ?? mapped?.customer ?? null;
  const statusCode = localStatusCode ?? estimate?.statusCode ?? '';
  const approvalStatus = estimate?.approvalStatus ?? 'none';
  const gated = estimate?.gated ?? false;
  // The loaded record's next-moves only describe the status it was loaded
  // at; right after a transition (until the refetch lands) fall back to the
  // static map for the new status rather than offer stale options.
  const nextStatusCodes = statusCode === estimate?.statusCode ? estimate?.nextStatusCodes : undefined;
  const isTerminal = ESTIMATE_TERMINAL_STATUSES.has(statusCode);
  const customFieldValues = localCustomFields ?? mapped?.customFieldValues ?? {};
  const editVersion = useEditVersion({
    version: estimate?.recordVersion,
    isEditing: [localData, localLineItems, localCustomer, localCustomFields].some((value) => value !== null),
    restoredVersion: restored?.editVersion,
  });

  const set = useCallback(
    (key: string, value: unknown) => setLocalData((prev) => {
      const current = prev ?? mapped?.data ?? {};
      if (key === 'ship_same_as_bill' && value === true) {
        return { ...current, ...shipSameAsBillFields(current, customer?.name), [key]: value };
      }
      return { ...current, [key]: value };
    }),
    [mapped, customer],
  );
  const setCustomField = useCallback(
    (key: string, value: unknown) =>
      setLocalCustomFields((prev) => ({ ...(prev ?? mapped?.customFieldValues ?? {}), [key]: value })),
    [mapped],
  );

  // Status changes are saved by their own transition mutation the moment they are
  // picked, so they are excluded from the snapshot — only unsaved form edits count.
  const guard = useUnsavedChangesGuard(
    { data, lineItems, customer, customFieldValues },
    Boolean(mapped),
    inventoryReturn.isRestored,
  );

  const headerTaxPercent = parseFloat(String(data.sales_tax_pct ?? '')) || 0;

  const { subtotal, discountAmt, taxTotal, total } = useMemo(() => {
    const subtotal = lineItems.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
    const discountAmt = lineItems.reduce((s, r) => {
      const base = (parseFloat(r.quantity) || 0) * (parseFloat(r.unitPrice) || 0);
      return s + base * ((parseFloat(r.discount) || 0) / 100);
    }, 0);
    const taxTotal = subtotal * (headerTaxPercent / 100);
    return { subtotal, discountAmt, taxTotal, total: subtotal - discountAmt + taxTotal };
  }, [lineItems, headerTaxPercent]);

  const transition = useMutation({
    mutationFn: (toStatusCode: string) => estimateService.transition(id, toStatusCode),
    onSuccess: (updated) => {
      setLocalStatusCode(updated.statusCode);
      editVersion.advance(updated.recordVersion);
      queryClient.invalidateQueries({ queryKey: ['estimate', id] });
      queryClient.invalidateQueries({ queryKey: ['estimates'] });
      toast.success(`Moved to ${statusToastLabel(ESTIMATE_STATUS_CODES, updated.statusCode)}.`);
    },
  });

  const handleStatusChange = useCallback(
    (toCode: string) => {
      if (toCode !== statusCode) {
        setLocalStatusCode(toCode);
        transition.mutate(toCode);
      }
    },
    // transition.mutate is a stable reference from TanStack Query
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusCode, transition.mutate],
  );

  const save = useMutation({
    mutationFn: () => {
      const badPhone = firstInvalidPhoneLabel([...BILL_TO_FIELDS, ...SHIP_TO_FIELDS], data);
      if (badPhone) throw new Error(`Enter a valid phone number for ${badPhone}.`);
      return estimateService.updateEstimate(id, { ...toCreatePayload(data, lineItems, customFieldValues), expectedVersion: editVersion.expectedVersion });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['estimate', id] });
      queryClient.invalidateQueries({ queryKey: ['estimates'] });
      guard.markClean();
      navigate(`/sales/estimate/${id}`);
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(save.error ?? transition.error);

  if (isLoading) return <div className="p-6"><Spinner label="Loading estimate…" /></div>;
  if (loadError || !estimate)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(loadError, 'Failed to load estimate.')}</ErrorNote></div>;

  const saveError = save.error ?? transition.error;

  if (isTerminal) {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
        <CrmPageHeader
          backLabel="Estimates"
          onBack={() => navigate(`/sales/estimate/${id}`)}
          icon={FileSpreadsheet}
          title={estimate.estimateNumber || 'Estimate'}
          subtitle={estimate.customer.name}
        />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <Lock className="size-8 text-stone-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-stone-700">
            This estimate is {estimate.status} and can no longer be edited.
          </p>
          <p className="text-xs text-stone-500">{estimate.status} estimates are locked server-side.</p>
          <button
            type="button"
            onClick={() => navigate(`/sales/estimate/${id}`)}
            className="mt-2 rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 transition-colors"
          >
            Back to estimate
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form
        onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        className="flex flex-col flex-1 min-h-0"
      >
        <CrmPageHeader
          backLabel="Estimates"
          onBack={() => navigate('/sales/estimate')}
          icon={FileSpreadsheet}
          title={estimate.estimateNumber || 'Estimate'}
          subtitle={customer?.name ?? 'Edit estimate'}
          actions={(
            <button type="submit" disabled={save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {save.isPending ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
              {save.isPending ? 'Saving…' : 'Save Changes'}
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
              {saveErrorMessage(saveError, 'Failed to save estimate.')}
            </p>
          </div>
        )}

        <InventoryItemReturnContext.Provider
          value={inventoryReturn.provide({ editVersion: editVersion.editingVersion, activeTab, localData, localLineItems, localCustomer, localCustomFields }, guard.markClean)}
        >
          <EstimateFormBody
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            estimateId={id}
            data={data}
            set={set}
            lineItems={lineItems}
            setLineItems={setLocalLineItems}
            customer={customer}
            setCustomer={setLocalCustomer}
            customerLocked
            customFieldValues={customFieldValues}
            setCustomField={setCustomField}
            lookups={lookups}
            subtotal={subtotal}
            discountAmt={discountAmt}
            taxTotal={taxTotal}
            total={total}
            statusControl={(
              <EstimateStatusControl
                estimate={{ statusCode, approvalStatus, gated, nextStatusCodes }}
                onChange={handleStatusChange}
                disabled={transition.isPending}
              />
            )}
          />
        </InventoryItemReturnContext.Provider>

        <FormActionBar
          onCancel={() => navigate(`/sales/estimate/${id}`)}
          isPending={save.isPending}
        />
      </form>
    </div>
  );
}
