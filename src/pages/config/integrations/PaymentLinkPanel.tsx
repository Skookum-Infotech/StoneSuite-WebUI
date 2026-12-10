import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { PAY_LINK_OPTIONS, PAY_LINK_SETTING_KEY, payLinkWarning } from '@/lib/payLinkSetting';
import { payLinkSettingService } from '@/services/payLinkSettingService';
import type { PayLinkChoice } from '@/types/payLink';
import { PaymentLinkChoiceMark } from './PaymentLinkChoiceMark';

interface PaymentLinkPanelProps {
  canConfigure: boolean;
}

/**
 * The "Invoice payment links" card on Sync options: whether invoices get a pay link from
 * Stripe, Square, both or neither. Saves as soon as a choice is picked.
 */
export function PaymentLinkPanel({ canConfigure }: PaymentLinkPanelProps) {
  const qc = useQueryClient();
  const name = useId();
  const headingId = useId();
  const settingQ = useQuery({ queryKey: PAY_LINK_SETTING_KEY, queryFn: payLinkSettingService.get });
  const save = useMutation({
    mutationFn: (next: PayLinkChoice) => payLinkSettingService.set(next),
    onSuccess: (next) => {
      qc.setQueryData(PAY_LINK_SETTING_KEY, next);
      // Every open invoice may now offer different links.
      void qc.invalidateQueries({ queryKey: ['invoice'] });
      toast.success('Payment link setting saved.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not save the payment link setting.')),
  });

  if (settingQ.isLoading) return <Spinner label="Loading payment link setting…" />;
  if (settingQ.isError || !settingQ.data) {
    return <ErrorNote>{apiErrorMessage(settingQ.error, 'Could not load the payment link setting.')}</ErrorNote>;
  }

  const setting = settingQ.data;
  const choice: PayLinkChoice = save.isPending && save.variables ? save.variables : setting.choice;
  const warning = payLinkWarning(choice, setting.connected);

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-5 rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]"
    >
      <div>
        <h2 id={headingId} className="text-base font-semibold text-stone-950 dark:text-white">
          Invoice payment links
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-stone-500">
          Which payment buttons customers see on a sent invoice. Links from a provider you switch off are taken down.
        </p>
        {warning && (
          <p role="status" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {warning}
          </p>
        )}
        {setting.updatedAt && (
          <p className="mt-3 text-xs text-stone-400">
            Last changed {new Date(setting.updatedAt).toLocaleDateString()}
            {setting.updatedBy ? ` by ${setting.updatedBy}` : ''}
          </p>
        )}
      </div>

      <fieldset disabled={!canConfigure || save.isPending} className="min-w-0">
        <legend className="sr-only">Invoice payment links from</legend>
        <div className="grid gap-2">
          {PAY_LINK_OPTIONS.map((o) => {
            const selected = choice === o.value;
            return (
              <label
                key={o.value}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40 ${
                  selected
                    ? 'border-brand bg-brand/10'
                    : 'border-stone-200 hover:border-stone-300 dark:border-stone-800 dark:hover:border-stone-700'
                }`}
              >
                <input
                  type="radio"
                  name={name}
                  value={o.value}
                  checked={selected}
                  onChange={() => save.mutate(o.value)}
                  aria-label={`Invoice payment links from ${o.label}`}
                  className="sr-only"
                />
                <span className="flex h-9 w-14 shrink-0 items-center justify-center gap-1 rounded-md bg-stone-50 dark:bg-stone-800">
                  {o.value === 'none' ? (
                    <Ban className="size-5 text-stone-500" aria-hidden="true" />
                  ) : (
                    <PaymentLinkChoiceMark choice={o.value} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-stone-900 dark:text-white">{o.label}</span>
                  <span className="block text-xs text-stone-500">{o.hint}</span>
                </span>
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${
                    selected ? 'border-brand' : 'border-stone-300 dark:border-stone-600'
                  }`}
                  aria-hidden="true"
                >
                  {selected && <span className="size-1.5 rounded-full bg-brand" />}
                </span>
              </label>
            );
          })}
        </div>
        {!canConfigure && (
          <p className="mt-2 text-xs text-stone-500">Changing this setting needs Integration Configure access.</p>
        )}
      </fieldset>
    </section>
  );
}
