import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { stripeKeyMode, stripeKeysSchema } from '@/lib/stripeForm';
import type { StripeKeys } from '@/types/stripe';

interface StripeKeysFormProps {
  /** A key is already saved, so either field may be left blank. */
  connected: boolean;
  pending: boolean;
  onSave: (keys: StripeKeys) => Promise<unknown>;
}

const INPUT =
  'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100';
const LABEL = 'block text-xs font-semibold text-stone-700 dark:text-stone-300';

/** The tenant's own Stripe key and signing secret. Both are write-only: neither is shown again. */
export function StripeKeysForm({ connected, pending, onSave }: StripeKeysFormProps) {
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<StripeKeys>({
    resolver: zodResolver(stripeKeysSchema(connected)),
    defaultValues: { secretKey: '', webhookSecret: '' },
  });
  const mode = stripeKeyMode(useWatch({ control, name: 'secretKey' }));
  const submit = handleSubmit((keys) => onSave(keys).then(() => reset(), () => undefined));

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="stripe-secret-key" className={LABEL}>Stripe secret key</label>
        <input
          id="stripe-secret-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={connected ? 'Leave blank to keep the saved key' : 'rk_test_… or sk_test_…'}
          className={INPUT}
          {...register('secretKey')}
        />
        {mode && (
          <p className="mt-1 text-xs text-stone-500">{mode === 'live' ? 'Live mode key' : 'Test mode key'}</p>
        )}
        {errors.secretKey && <p role="alert" className="mt-1 text-xs text-destructive">{errors.secretKey.message}</p>}
        <p className="mt-1 text-xs text-stone-500">
          A restricted key is safest: Payment Links, Products, Prices and Webhook Endpoints set to Write, Checkout
          Sessions to Read.
        </p>
      </div>
      <div>
        <label htmlFor="stripe-webhook-secret" className={LABEL}>Webhook signing secret (optional)</label>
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
        <p className="mt-1 text-xs text-stone-500">Only needed if StoneSuite cannot set the webhook up for you.</p>
      </div>
      <button
        type="submit"
        disabled={pending}
        aria-label={connected ? 'Save keys' : 'Test and connect'}
        className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
      >
        {pending ? 'Checking with Stripe…' : connected ? 'Save keys' : 'Test and connect'}
      </button>
    </form>
  );
}
