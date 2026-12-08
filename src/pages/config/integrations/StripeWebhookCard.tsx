import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import type { StripeStatus } from '@/types/stripe';

const EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
];

/** How Stripe tells StoneSuite about payments, and what to do when it cannot yet. */
export function StripeWebhookCard({ status }: { status: StripeStatus }) {
  const copy = () =>
    navigator.clipboard.writeText(status.webhookUrl).then(
      () => toast.success('Webhook address copied.'),
      () => toast.error('Could not copy the address.'),
    );
  const missing = status.connected && !status.hasWebhookSecret;

  return (
    <section aria-label="Payment notifications" className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Payment notifications (webhook)</h2>
      {missing && (
        <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          No payment links are created yet: without a signing secret, a payment would not be recorded here.
        </p>
      )}
      {status.webhookError && (
        <p role="alert" className="mt-2 text-xs text-destructive">{status.webhookError}</p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-800 dark:bg-stone-800 dark:text-stone-200">
          {status.webhookUrl}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label="Copy webhook address"
          className="shrink-0 rounded-lg border border-stone-300 p-2 text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
        >
          <Copy className="size-4" aria-hidden="true" />
        </button>
      </div>
      {status.autoWebhook ? (
        <p className="mt-2 text-xs text-stone-500">StoneSuite adds this address to your Stripe account when you save a key.</p>
      ) : (
        <p className="mt-2 text-xs text-stone-500">
          In Stripe, go to Developers, then Webhooks, add this address with the events {EVENTS.join(', ')}, and paste its
          signing secret above. If Stripe cannot reach this address, forward events to it with the Stripe CLI.
        </p>
      )}
      {status.lastEventAt && (
        <p className="mt-2 text-xs text-stone-500">Last event: {new Date(status.lastEventAt).toLocaleString()}.</p>
      )}
    </section>
  );
}
