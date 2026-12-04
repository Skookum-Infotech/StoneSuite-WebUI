import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FilePlus, AlertCircle, Loader2, Save } from 'lucide-react';
import { vendorCreditService } from '@/services/vendorCreditService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useEditVersion } from '@/hooks/useEditVersion';
import { saveErrorMessage } from '@/lib/versionConflict';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useScrollToError } from '@/hooks/useScrollToError';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { VendorCreditFormBody } from './components/VendorCreditFormBody';
import {
  EDIT_FIELDS, fromVendorCredit, toUpdatePayload, VC_EDITABLE_STATUSES,
  vcStatusLabel, PAGE_TABS, type PageTab,
} from '@/lib/vendorCreditForm';

// Stable empty default so the unsaved-changes baseline doesn't see a brand new
// object every render before the credit loads.
const EMPTY_CUSTOM: Record<string, unknown> = {};

export default function EditVendorCreditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<PageTab>(PAGE_TABS[0].key);
  const [localData, setLocalData] = useState<Record<string, unknown> | null>(null);
  const [localCustomFields, setLocalCustomFields] = useState<Record<string, unknown> | null>(null);

  const { data: credit, isLoading, error: loadError } = useQuery({
    queryKey: ['vendor-credit', id],
    queryFn: () => vendorCreditService.getVendorCredit(id),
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
    if (credit?.vendorCreditNumber) {
      setLabel(id, credit.vendorCreditNumber);
      return () => clearLabel(id);
    }
  }, [id, credit?.vendorCreditNumber, setLabel, clearLabel]);

  const mapped = useMemo(() => (credit ? fromVendorCredit(credit) : null), [credit]);
  const data = localData ?? mapped?.data ?? {};
  const customFieldValues = localCustomFields ?? mapped?.customFieldValues ?? EMPTY_CUSTOM;
  const editVersion = useEditVersion({
    version: credit?.recordVersion,
    isEditing: [localData, localCustomFields].some((value) => value !== null),
  });
  const isLocked = credit ? !VC_EDITABLE_STATUSES.has(credit.statusCode) : false;

  // Baseline against the loaded record, not the empty defaults, so simply
  // opening the page never counts as an edit. A locked credit is read-only —
  // nothing to lose.
  const guard = useUnsavedChangesGuard(
    { data, customFieldValues },
    Boolean(mapped) && !isLocked,
  );

  const set = useCallback(
    (key: string, value: unknown) => setLocalData((prev) => ({ ...(prev ?? mapped?.data ?? {}), [key]: value })),
    [mapped],
  );
  const setCustomField = useCallback(
    (key: string, value: unknown) =>
      setLocalCustomFields((prev) => ({ ...(prev ?? mapped?.customFieldValues ?? {}), [key]: value })),
    [mapped],
  );

  const save = useMutation({
    mutationFn: () => vendorCreditService.updateVendorCredit(id, { ...toUpdatePayload(data, customFieldValues), expectedVersion: editVersion.expectedVersion }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['vendor-credit', id], updated);
      queryClient.invalidateQueries({ queryKey: ['vendor-credits'] });
      guard.markClean();
      navigate(`/purchases/vendor_credit/${id}`);
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(save.error);

  if (isLoading) return <div className="p-6"><Spinner label="Loading vendor credit…" /></div>;
  if (loadError || !credit)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(loadError, 'Failed to load vendor credit.')}</ErrorNote></div>;

  // The backend accepts PATCH only at DRFT (vendorcredit/store_update.go).
  // Saying so up front beats letting the user retype a form the server will
  // reject.
  if (!VC_EDITABLE_STATUSES.has(credit.statusCode)) {
    return (
      <div className="p-6">
        <ErrorNote>
          {`A ${vcStatusLabel(credit.statusCode).toLowerCase()} vendor credit can no longer be edited.`}
        </ErrorNote>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="flex flex-col flex-1 min-h-0">
        <CrmPageHeader
          backLabel="Vendor Credits"
          onBack={() => navigate(`/purchases/vendor_credit/${id}`)}
          icon={FilePlus}
          title={credit.vendorCreditNumber || 'Vendor Credit'}
          subtitle={credit.vendor.name}
          actions={(
            <button type="submit" disabled={save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {save.isPending ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
              {save.isPending ? 'Saving…' : 'Save Changes'}
            </button>
          )}
        />

        {save.error && (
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
              {saveErrorMessage(save.error, 'Failed to save vendor credit.')}
            </p>
          </div>
        )}

        <VendorCreditFormBody
          shell={{ activeTab, setActiveTab, vendorCreditId: id }}
          form={{
            fields: EDIT_FIELDS, data, set, lookups,
            customFieldValues, setCustomField,
          }}
          vendor={{ value: mapped?.vendor ?? credit.vendor, onChange: () => undefined, locked: true }}
        />

        <FormActionBar
          onCancel={() => navigate(`/purchases/vendor_credit/${id}`)}
          isPending={save.isPending}
        />
      </form>
    </div>
  );
}
