import { Copy, CreditCard, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PayProvider, ProviderPayLink } from '@/types/payLink';

interface PayProviderActionsProps {
  link: ProviderPayLink;
  /** More than one provider is offered, so each must say which it is. */
  many: boolean;
  isPortal: boolean;
  creating: boolean;
  onCreate: (provider: PayProvider) => void;
}

const PRIMARY =
  'flex w-full items-center justify-center gap-2 rounded-full bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-700 disabled:opacity-60';
const SECONDARY =
  'flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-stone-600 transition-colors hover:bg-stone-100';

/** What each provider is called on the buttons that name it. */
const PROVIDER_NAME: Record<PayProvider, string> = { stripe: 'Stripe', square: 'Square' };
const PAY_LABEL: Record<PayProvider, string> = { stripe: 'Pay by card (Stripe)', square: 'Pay with Square' };

/**
 * One provider's buttons on the payment card. A customer gets a single pay button; staff
 * open or copy the link, or create it when it is missing. Links open in this tab so the
 * provider can bring the payer back.
 */
export function PayProviderActions({ link, many, isPortal, creating, onCreate }: PayProviderActionsProps) {
  const name = PROVIDER_NAME[link.provider];
  // With a single provider the buttons keep their plain names.
  const named = (plain: string, withName: string) => (many ? withName : plain);

  const copy = () =>
    navigator.clipboard.writeText(link.url).then(
      () => toast.success('Payment link copied.'),
      () => toast.error('Could not copy the link.'),
    );

  if (!link.url) {
    const label = named('Create payment link', `Create ${name} payment link`);
    return (
      <button type="button" onClick={() => onCreate(link.provider)} disabled={creating} aria-label={label} className={PRIMARY}>
        {creating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <CreditCard className="size-4" aria-hidden="true" />}
        {creating ? 'Creating…' : label}
      </button>
    );
  }
  if (isPortal) {
    return (
      <a href={link.url} aria-label={named('Pay this invoice online', PAY_LABEL[link.provider])} className={PRIMARY}>
        <CreditCard className="size-4" aria-hidden="true" />
        {named('Pay Online', PAY_LABEL[link.provider])}
      </a>
    );
  }
  return (
    <>
      <a href={link.url} aria-label={named('Open the payment page', `Open the ${name} payment page`)} className={PRIMARY}>
        <CreditCard className="size-4" aria-hidden="true" />
        {named('Open payment page', `Open ${name} payment page`)}
      </a>
      <button type="button" onClick={copy} aria-label={named('Copy payment link', `Copy ${name} payment link`)} className={SECONDARY}>
        <Copy className="size-3.5" aria-hidden="true" />
        {named('Copy payment link', `Copy ${name} link`)}
      </button>
    </>
  );
}
