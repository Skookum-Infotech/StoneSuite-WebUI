import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote } from '@/components/tenant/ui';
import { CUSTOMER_ENTITY, customerRuleOptions, effectiveNote, SYNC_RULES_KEY } from '@/lib/syncRules';
import { integrationRulesService } from '@/services/integrationRulesService';
import type { SyncRuleChoice } from '@/types/integrationRules';

interface SyncRulesCardProps {
  canConfigure: boolean;
}

/**
 * Sync rules on the Integrations hub: which connected integration may change
 * StoneSuite customers. Every integration still receives customers; only the
 * chosen one's edits come back. Leads and prospects live only in the CRMs (HubSpot
 * and Salesforce), where the latest edit wins, so they need no rule.
 */
export function SyncRulesCard({ canConfigure }: SyncRulesCardProps) {
  const qc = useQueryClient();
  const name = useId();
  const headingId = useId();
  const rulesQ = useQuery({ queryKey: SYNC_RULES_KEY, queryFn: integrationRulesService.list });
  const save = useMutation({
    mutationFn: (source: SyncRuleChoice) => integrationRulesService.set(CUSTOMER_ENTITY, source),
    onSuccess: (next) => {
      qc.setQueryData(SYNC_RULES_KEY, next);
      toast.success('Customer sync rule saved.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not save the customer sync rule.')),
  });

  if (rulesQ.isError) return <ErrorNote>{apiErrorMessage(rulesQ.error, 'Could not load sync rules.')}</ErrorNote>;
  const data = rulesQ.data;
  const rule = data?.rules.find((r) => r.entity === CUSTOMER_ENTITY);
  if (!data || !rule || data.connected.length === 0) return null;

  const choice = save.isPending && save.variables ? save.variables : rule.choice;
  const note = effectiveNote(rule);

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 id={headingId} className="text-sm font-semibold text-stone-950 dark:text-white">
        Sync rules
      </h2>
      <p className="mt-1 text-xs text-stone-500">
        Customers are sent to every connected integration. Choose which one may also change them in StoneSuite, so two
        systems never overwrite each other. Leads and prospects can always be changed from HubSpot and Salesforce.
      </p>
      <fieldset className="mt-4" disabled={!canConfigure || save.isPending}>
        <legend className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          Customers can be changed from
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {customerRuleOptions(data.connected, rule.choice).map((o) => (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${
                choice === o.value
                  ? 'border-brand bg-brand/10 dark:bg-brand/10'
                  : 'border-stone-200 dark:border-stone-800'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={choice === o.value}
                disabled={!o.enabled}
                onChange={() => save.mutate(o.value)}
                aria-label={`Customers can be changed from ${o.label}`}
                className="mt-0.5 accent-brand"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-stone-900 dark:text-white">{o.label}</span>
                <span className="block text-xs text-stone-500">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {note && (
        <p className="mt-3 text-xs text-stone-600 dark:text-stone-300" aria-live="polite">
          {note}
        </p>
      )}
    </section>
  );
}
