import type { PayLinkChoice, PayProvider } from '@/types/payLink';

export const PAY_LINK_SETTING_KEY = ['integrations', 'payment-links'] as const;

export const PAY_PROVIDER_NAME: Record<PayProvider, string> = { stripe: 'Stripe', square: 'Square' };

export const PAY_LINK_OPTIONS: { value: PayLinkChoice; label: string; hint: string }[] = [
  { value: 'both', label: 'Stripe and Square', hint: 'The customer picks which one to pay with.' },
  { value: 'stripe', label: 'Stripe only', hint: 'Customers pay through your Stripe account.' },
  { value: 'square', label: 'Square only', hint: 'Customers pay through your Square account.' },
  { value: 'none', label: 'No online payment', hint: 'Invoices carry no payment button.' },
];

const PROVIDERS: PayProvider[] = ['stripe', 'square'];

/** What to tell the admin when the choice needs a provider that isn't connected; '' when it doesn't. */
export function payLinkWarning(choice: PayLinkChoice, connected: PayProvider[]): string {
  if (choice === 'none') return '';
  const wanted = choice === 'both' ? PROVIDERS : [choice];
  const missing = wanted.filter((p) => !connected.includes(p));
  if (missing.length === 0) return '';
  if (missing.length === PROVIDERS.length) {
    return 'Neither Stripe nor Square is connected, so invoices get no payment button.';
  }
  const name = PAY_PROVIDER_NAME[missing[0]];
  const other = wanted.find((p) => !missing.includes(p));
  return other
    ? `${name} isn't connected, so invoices get a ${PAY_PROVIDER_NAME[other]} link only.`
    : `${name} isn't connected, so invoices get no payment button.`;
}
