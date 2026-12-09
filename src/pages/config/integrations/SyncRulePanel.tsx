import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { effectiveLabel, effectiveNote, RULE_COPY, ruleOptions, SYNC_RULES_KEY } from '@/lib/syncRules';
import { integrationRulesService } from '@/services/integrationRulesService';
import type { SyncRule, SyncRuleChoice } from '@/types/integrationRules';
import { INTEGRATIONS } from './integrationsCatalog';

interface SyncRulePanelProps {
  rule: SyncRule;
  connected: string[];
  canConfigure: boolean;
}

/** The logo for a choice: an integration's own, or an icon for Automatic / Only StoneSuite. */
function ChoiceMark({ value }: { value: SyncRuleChoice }) {
  if (value === 'auto') return <Sparkles className="size-5 text-brand-dark" aria-hidden="true" />;
  if (value === 'none') return <Ban className="size-5 text-stone-500" aria-hidden="true" />;
  const logo = INTEGRATIONS.find((i) => i.id === value)?.logo;
  return logo ? <img src={logo} alt="" className="size-6 object-contain" /> : null;
}

/**
 * One sync rule on the Sync options page: which integration's edits to one kind of
 * record may come back into StoneSuite. Saves as soon as a choice is picked.
 */
export function SyncRulePanel({ rule, connected, canConfigure }: SyncRulePanelProps) {
  const qc = useQueryClient();
  const name = useId();
  const headingId = useId();
  const copy = RULE_COPY[rule.entity];
  const save = useMutation({
    mutationFn: (source: SyncRuleChoice) => integrationRulesService.set(rule.entity, source),
    onSuccess: (next) => {
      qc.setQueryData(SYNC_RULES_KEY, next);
      toast.success(`${copy.title} sync rule saved.`);
    },
    onError: (e) => toast.error(apiErrorMessage(e, `Could not save the ${copy.noun} sync rule.`)),
  });

  const choice = save.isPending && save.variables ? save.variables : rule.choice;
  const note = effectiveNote(rule);

  return (
    <section
      id={`rule-${rule.entity}`}
      aria-labelledby={headingId}
      className="scroll-mt-6 grid gap-5 rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]"
    >
      <div>
        <h2 id={headingId} className="text-base font-semibold text-stone-950 dark:text-white">
          {copy.title}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-stone-500">{copy.blurb}</p>
        <p className="mt-4 text-xs text-stone-500">Changes come back from</p>
        <p className="mt-1 inline-flex items-center gap-2 rounded-full bg-stone-100 px-2.5 py-1 text-sm font-semibold text-stone-900 dark:bg-stone-800 dark:text-white">
          <span
            className={`size-1.5 rounded-full ${rule.effective === 'none' ? 'bg-stone-400' : 'bg-emerald-500'}`}
            aria-hidden="true"
          />
          {effectiveLabel(rule.effective)}
        </p>
        {note && (
          <p className="mt-2 text-xs text-stone-600 dark:text-stone-300" aria-live="polite">
            {note}
          </p>
        )}
        {rule.updatedAt && (
          <p className="mt-3 text-xs text-stone-400">
            Last changed {new Date(rule.updatedAt).toLocaleDateString()}
            {rule.updatedBy ? ` by ${rule.updatedBy}` : ''}
          </p>
        )}
      </div>

      <fieldset disabled={!canConfigure || save.isPending} className="min-w-0">
        <legend className="sr-only">{copy.title} can be changed from</legend>
        <div className="grid gap-2">
          {ruleOptions(rule, connected).map((o) => {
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
                  disabled={!o.enabled}
                  onChange={() => save.mutate(o.value)}
                  aria-label={`${copy.title} can be changed from ${o.label}`}
                  className="sr-only"
                />
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-stone-50 dark:bg-stone-800">
                  <ChoiceMark value={o.value} />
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
          <p className="mt-2 text-xs text-stone-500">Changing a sync rule needs Integration Configure access.</p>
        )}
      </fieldset>
    </section>
  );
}
