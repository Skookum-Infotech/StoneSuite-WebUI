import type { StripeStatus } from '@/types/stripe';

interface StripeConnectionCardProps {
  status: StripeStatus;
  canConfigure: boolean;
  checking: boolean;
  onCheck: () => void;
  onDisconnect: () => void;
}

const PILL = 'rounded-full px-2 py-0.5 text-[11px] font-semibold';
const BUTTON =
  'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800';

/** The saved connection: which mode it is in, whether it works, and test or remove it. */
export function StripeConnectionCard({ status, canConfigure, checking, onCheck, onDisconnect }: StripeConnectionCardProps) {
  const refused = status.state === 'auth_error';
  const live = status.mode === 'live';
  return (
    <section aria-label="Stripe connection" className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-950 dark:text-white">
        {refused ? 'Not working' : 'Connected'}
        <span className={`${PILL} ${live ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'}`}>
          {live ? 'Live mode' : 'Test mode'}
        </span>
        {refused && (
          <span className={`${PILL} bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300`}>Authentication error</span>
        )}
      </h2>
      {refused && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{status.message}</p>}
      <p className="mt-1 text-xs text-stone-500">
        Key ending {status.keyHint}.
        {!live && ' No real money moves in test mode.'}
      </p>
      {canConfigure && (
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onCheck} disabled={checking} aria-label="Test connection" className={BUTTON}>
            {checking ? 'Testing…' : 'Test connection'}
          </button>
          <button type="button" onClick={onDisconnect} aria-label="Disconnect Stripe" className={BUTTON}>
            Disconnect
          </button>
        </div>
      )}
    </section>
  );
}
