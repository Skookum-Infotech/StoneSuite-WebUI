import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { stripeKeyMode, stripeKeysSchema } from '@/lib/stripeForm';
import type { StripeKeys } from '@/types/stripe';

/** First connection, a new key, or only the signing secret. */
export type StripeKeysVariant = 'connect' | 'replace' | 'secret';

interface StripeKeysFormProps {
  variant: StripeKeysVariant;
  pending: boolean;
  onSave: (keys: StripeKeys) => Promise<unknown>;
  onCancel?: () => void;
}

const SUBMIT_LABEL: Record<StripeKeysVariant, string> = {
  connect: 'Test and connect',
  replace: 'Save new key',
  secret: 'Save signing secret',
};
const INPUT =
  'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100';
const LABEL = 'block text-xs font-semibold text-stone-700 dark:text-stone-300';

/** The tenant's own Stripe key and signing secret. Both are write-only: neither is shown again. */
export function StripeKeysForm({ variant, pending, onSave, onCancel }: StripeKeysFormProps) {
  const secretOnly = variant === 'secret';
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<StripeKeys>({
    resolver: zodResolver(stripeKeysSchema(secretOnly)),
    defaultValues: { secretKey: '', webhookSecret: '' },
  });
  const mode = stripeKeyMode(useWatch({ control, name: 'secretKey' }));
  const submit = handleSubmit((keys) => onSave(keys).then(() => reset(), () => undefined));

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!secretOnly && (
        <div>
          <label htmlFor="stripe-secret-key" className={LABEL}>Stripe secret key</label>
          <input
            id="stripe-secret-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="rk_test_… or sk_test_…"
            className={INPUT}
            {...register('secretKey')}
          />
          {mode && (
            <p className="mt-1 text-xs text-stone-500">{mode === 'live' ? 'Live mode key' : 'Test mode key'}</p>
          )}
          {errors.secretKey && <p role="alert" className="mt-1 text-xs text-destructive">{errors.secretKey.message}</p>}
        </div>
      )}
      <div>
        <label htmlFor="stripe-webhook-secret" className={LABEL}>
          {secretOnly ? 'Webhook signing secret' : 'Webhook signing secret (optional)'}
        </label>
        <input
          id="stripe-webhook-secret"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="whsec_…"
          className={INPUT}
          {...register('webhookSecret')}
        />
        {errors.webhookSecret && (
          <p role="alert" className="mt-1 text-xs text-destructive">{errors.webhookSecret.message}</p>
        )}
        {!secretOnly && (
          <p className="mt-1 text-xs text-stone-500">Only needed if you add the webhook in Stripe yourself.</p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          aria-label={SUBMIT_LABEL[variant]}
          className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
        >
          {pending ? 'Checking with Stripe…' : SUBMIT_LABEL[variant]}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            aria-label="Cancel"
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
