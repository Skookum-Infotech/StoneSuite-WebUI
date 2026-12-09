import type { StripeStatus } from '@/types/stripe';
import { IntegrationCopyValue } from './IntegrationCopyValue';

const WEBHOOKS_URL = 'https://dashboard.stripe.com/webhooks';
const EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
];
const LINK = 'font-semibold underline underline-offset-2';

/** Adding the webhook in Stripe by hand, for when StoneSuite cannot do it. */
export function StripeWebhookSteps({ status }: { status: StripeStatus }) {
  return (
    <ul className="mt-1 list-disc space-y-2 pl-4">
      <li>
        Open{' '}
        <a href={WEBHOOKS_URL} target="_blank" rel="noreferrer" className={LINK}>Webhooks in Stripe</a>{' '}
        and choose <strong>Create an event destination</strong>.
      </li>
      <li>
        Choose <strong>Your account</strong>, and the <strong>Snapshot</strong> payload (not Thin).
      </li>
      <li>
        Select these three events:
        <IntegrationCopyValue value={EVENTS.join(', ')} label="event names" />
      </li>
      <li>
        Choose <strong>Webhook endpoint</strong> and paste this as the Endpoint URL:
        <IntegrationCopyValue value={status.webhookUrl} label="webhook address" />
        <span className="mt-1 block text-stone-500">
          If Stripe cannot reach this address (your own computer, for example), forward events to it with the Stripe CLI.
        </span>
      </li>
      <li>
        Choose <strong>Reveal secret</strong>, copy the value starting <code>whsec_</code>, and save it here as the
        webhook signing secret.
      </li>
    </ul>
  );
}
