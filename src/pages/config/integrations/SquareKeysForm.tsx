import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { squareConnectSchema, type SquareConnectForm } from '@/lib/squareForm';
import type { SquareConnectInput, SquareEnvironment } from '@/types/square';

/** First connection, a new token, or only the webhook signature key. */
export type SquareKeysVariant = 'connect' | 'replace' | 'webhook';

interface SquareKeysFormProps {
  variant: SquareKeysVariant;
  /** The environment already saved, kept when only the signature key is entered. */
  environment?: SquareEnvironment;
  pending: boolean;
  onSave: (input: SquareConnectInput) => Promise<unknown>;
  onCancel?: () => void;
}

const SUBMIT_LABEL: Record<SquareKeysVariant, string> = {
  connect: 'Test and connect',
  replace: 'Save new token',
  webhook: 'Save signature key',
};
const ENVIRONMENTS: ReadonlyArray<readonly [value: SquareEnvironment, label: string]> = [
  ['sandbox', 'Sandbox (test)'],
  ['production', 'Production (real money)'],
];
const INPUT =
  'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100';
const LABEL = 'block text-xs font-semibold text-stone-700 dark:text-stone-300';

/** The tenant's own Square token and signature key. Both are write-only: neither is shown again. */
export function SquareKeysForm({ variant, environment = 'sandbox', pending, onSave, onCancel }: SquareKeysFormProps) {
  const webhookOnly = variant === 'webhook';
  const { register, handleSubmit, reset, formState: { errors } } = useForm<SquareConnectForm>({
    resolver: zodResolver(squareConnectSchema({ tokenRequired: !webhookOnly, webhookKeyRequired: webhookOnly })),
    defaultValues: { accessToken: '', environment, webhookKey: '' },
  });
  const submit = handleSubmit((form) =>
    onSave({ ...form, locationId: '' }).then(() => reset({ accessToken: '', environment: form.environment, webhookKey: '' }), () => undefined),
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!webhookOnly && (
        <>
          <fieldset>
            <legend className={LABEL}>Environment</legend>
            <div className="mt-1 flex flex-wrap gap-4">
              {ENVIRONMENTS.map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
                  <input type="radio" value={value} aria-label={label} {...register('environment')} />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-stone-500">The token must come from the same environment.</p>
          </fieldset>
          <div>
            <label htmlFor="square-access-token" className={LABEL}>Square access token</label>
            <input
              id="square-access-token"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="EAAA…"
              className={INPUT}
              {...register('accessToken')}
            />
            {errors.accessToken && <p role="alert" className="mt-1 text-xs text-destructive">{errors.accessToken.message}</p>}
          </div>
        </>
      )}
      <div>
        <label htmlFor="square-webhook-key" className={LABEL}>
          {webhookOnly ? 'Webhook signature key' : 'Webhook signature key (optional)'}
        </label>
        <input
          id="square-webhook-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          className={INPUT}
          {...register('webhookKey')}
        />
        {errors.webhookKey && <p role="alert" className="mt-1 text-xs text-destructive">{errors.webhookKey.message}</p>}
        {!webhookOnly && (
          <p className="mt-1 text-xs text-stone-500">Only needed if you add the webhook in Square yourself.</p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          aria-label={SUBMIT_LABEL[variant]}
          className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
        >
          {pending ? 'Checking with Square…' : SUBMIT_LABEL[variant]}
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
