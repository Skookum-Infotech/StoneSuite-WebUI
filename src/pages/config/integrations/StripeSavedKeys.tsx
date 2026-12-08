import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { StripeKeys, StripeStatus } from '@/types/stripe';
import { StripeKeysForm } from './StripeKeysForm';

interface StripeSavedKeysProps {
  status: StripeStatus;
  canConfigure: boolean;
  pending: boolean;
  onSave: (keys: StripeKeys) => Promise<unknown>;
  /** A form was closed, so any refusal it showed is stale. */
  onClose: () => void;
}

type Editing = 'replace' | 'secret' | null;

const BUTTON =
  'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800';
const BADGE = 'rounded-full px-2 py-0.5 text-[11px] font-semibold';
const GOOD = `${BADGE} bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300`;
const BAD = `${BADGE} bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300`;
const UNSET = `${BADGE} bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300`;
const ROW = 'flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5';
const TERM = 'w-44 text-xs font-semibold text-stone-700 dark:text-stone-300';
const VALUE = 'flex-1 font-mono text-xs text-stone-900 dark:text-stone-100';

/** What is stored, masked, and the only two ways to change it. */
export function StripeSavedKeys({ status, canConfigure, pending, onSave, onClose }: StripeSavedKeysProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const refused = status.state === 'auth_error';
  const hasSecret = status.hasWebhookSecret;
  const close = () => {
    setEditing(null);
    onClose();
  };
  const save = (keys: StripeKeys) => onSave(keys).then(close);

  return (
    <section aria-label="Stripe keys" className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-950 dark:text-white">
        {hasSecret && !refused && <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />}
        {hasSecret ? 'Your keys are saved' : 'Your secret key is saved'}
      </h2>
      <p className="mt-1 text-xs text-stone-500">
        They are stored encrypted and never shown again, so there is nothing to re-enter.
      </p>

      <dl className="mt-3 divide-y divide-stone-100 rounded-lg border border-stone-200 dark:divide-stone-800 dark:border-stone-700">
        <div className={ROW}>
          <dt className={TERM}>Secret key</dt>
          <dd className={VALUE}>•••• {status.keyHint}</dd>
          <dd className={refused ? BAD : GOOD}>{refused ? 'Refused by Stripe' : 'Saved'}</dd>
        </div>
        <div className={ROW}>
          <dt className={TERM}>Webhook signing secret</dt>
          <dd className={VALUE}>{hasSecret ? '••••••••' : ''}</dd>
          <dd className={hasSecret ? GOOD : UNSET}>{hasSecret ? 'Saved' : 'Not set'}</dd>
        </div>
      </dl>

      {!hasSecret && (
        <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          No payment links are created yet: without a signing secret, a payment would not be recorded here.
        </p>
      )}
      {status.webhookError && <p role="alert" className="mt-2 text-xs text-destructive">{status.webhookError}</p>}
      {status.lastEventAt && (
        <p className="mt-2 text-xs text-stone-500">
          Last payment event from Stripe: {new Date(status.lastEventAt).toLocaleString()}.
        </p>
      )}

      {canConfigure && editing === null && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing('replace')} aria-label="Replace keys" className={BUTTON}>
            Replace keys
          </button>
          <button
            type="button"
            onClick={() => setEditing('secret')}
            aria-label={hasSecret ? 'Replace signing secret' : 'Add signing secret'}
            className={BUTTON}
          >
            {hasSecret ? 'Replace signing secret' : 'Add signing secret'}
          </button>
        </div>
      )}
      {editing && (
        <div className="mt-4 border-t border-stone-100 pt-4 dark:border-stone-800">
          {editing === 'replace' && (
            <p className="mb-3 text-xs text-stone-600 dark:text-stone-300">
              The new key takes the place of the one ending {status.keyHint}. Nothing changes if Stripe refuses it. A key
              from another account or mode also retires the payment links made so far.
            </p>
          )}
          <StripeKeysForm variant={editing} pending={pending} onSave={save} onCancel={close} />
        </div>
      )}
    </section>
  );
}
