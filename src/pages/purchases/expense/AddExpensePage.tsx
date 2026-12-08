import { useState, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, AlertCircle, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { expenseService } from '@/services/expenseService';
import { apiErrorMessage } from '@/api/tenantClient';
import { FormActionBar } from '@/components/crm/FormPrimitives';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { UnsavedChangesPrompt } from '@/components/UnsavedChangesPrompt';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useScrollToError } from '@/hooks/useScrollToError';
import { type EditableFilesPanelHandle } from '@/components/crm/CrmSubTabsPanel';
import { ExpenseFormBody } from './components/ExpenseFormBody';
import {
  expenseDefaults, toCreatePayload, calcHeaderTotal, invalidLinePositions,
  PAGE_TABS, type PageTab, type ExpenseLineItem,
} from '@/lib/expenseForm';
import { CopySeedGate } from '@/components/tenant/CopySeedGate';
import { fromExpenseForCopy } from '@/lib/expenseCopy';
import { copySubtitle } from '@/lib/recordCopy';
import type { Expense } from '@/types/expense';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

/** `?copyFrom=<id>` opens the form pre-filled from that expense (see CopySeedGate). */
export default function AddExpensePage() {
  return (
    <CopySeedGate queryKey="expense" load={(id) => expenseService.getExpense(id)}>
      {(source) => <AddExpenseForm source={source} />}
    </CopySeedGate>
  );
}

function AddExpenseForm({ source }: { source?: Expense }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const panelRef = useRef<EditableFilesPanelHandle>(null);

  const seed = useMemo(() => (source ? fromExpenseForCopy(source) : null), [source]);

  const [activeTab, setActiveTab] = useState<PageTab>(PAGE_TABS[0].key);
  const [data, setData] = useState<Record<string, unknown>>(() => seed?.data ?? expenseDefaults());
  const [lineItems, setLineItems] = useState<ExpenseLineItem[]>(seed?.lineItems ?? []);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, unknown>>(seed?.customFieldValues ?? {});

  const set = useCallback((key: string, value: unknown) => setData((d) => ({ ...d, [key]: value })), []);
  const setCustomField = useCallback(
    (key: string, value: unknown) => setCustomFieldValues((v) => ({ ...v, [key]: value })),
    [],
  );

  const guard = useUnsavedChangesGuard({ data, lineItems, customFieldValues }, true, Boolean(seed));

  const total = useMemo(() => calcHeaderTotal(lineItems), [lineItems]);

  const createKey = useIdempotencyKey();
  const { mutate: save, isPending, error: saveError } = useMutation({
    mutationFn: () => {
      // The server requires every line to carry a category, a date, and a
      // non-negative amount; catch it here so the user sees which row is at
      // fault rather than a whole-form 400.
      const bad = invalidLinePositions(lineItems);
      if (bad.length > 0) {
        throw new Error(
          `Every line needs a category, a date, and an amount — check line ${bad.join(', ')}.`,
        );
      }
      const payload = toCreatePayload(data, lineItems, customFieldValues);
      // A retry of an unchanged form reuses the key, so the server returns the
      // record the first attempt made instead of creating a second one.
      return expenseService.createExpense(payload, createKey.keyFor(JSON.stringify(payload)));
    },
    onSuccess: async (exp) => {
      createKey.reset();
      toast.success('Expense created.');
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      if (panelRef.current?.hasStagedFiles()) {
        try { await panelRef.current.uploadStagedTo(exp.id); } catch { /* non-fatal */ }
      }
      guard.markClean();
      navigate('/purchases/expense');
    },
  });
  const errorRef = useScrollToError<HTMLDivElement>(saveError);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <UnsavedChangesPrompt guard={guard} />
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-col flex-1 min-h-0">
        <CrmPageHeader
          backLabel="Expenses"
          onBack={() => navigate('/purchases/expense')}
          icon={Wallet}
          title="New Expense"
          subtitle={source ? copySubtitle(source.expenseNumber) : 'Fields marked * are required.'}
          actions={(
            <button type="submit" disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 transition-all shadow-sm">
              {isPending ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
              {isPending ? 'Saving…' : 'Save Expense'}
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
              {apiErrorMessage(saveError, 'Failed to save expense claim.')}
            </p>
          </div>
        )}

        <ExpenseFormBody
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          data={data}
          set={set}
          lineItems={lineItems}
          setLineItems={setLineItems}
          customFieldValues={customFieldValues}
          setCustomField={setCustomField}
          total={total}
          filesPanelRef={panelRef}
        />

        <FormActionBar
          onCancel={() => navigate('/purchases/expense')}
          isPending={isPending}
          submitLabel="Save Expense"
        />
      </form>
    </div>
  );
}
