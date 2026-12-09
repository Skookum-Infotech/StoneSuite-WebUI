import type { StripeStatus } from '@/types/stripe';
import { IntegrationGuideStep } from './IntegrationGuideStep';
import { StripeWebhookSteps } from './StripeWebhookSteps';

const API_KEYS_URL = 'https://dashboard.stripe.com/apikeys';
const PERMISSIONS: ReadonlyArray<readonly [resource: string, access: string]> = [
  ['Payment Links', 'Write'],
  ['Products', 'Write'],
  ['Prices', 'Write'],
  ['Webhook Endpoints', 'Write'],
  ['Checkout Sessions', 'Read'],
];

/** The whole setup, in order, from the Stripe Dashboard to a first test payment. */
export function StripeSetupGuide({ status }: { status: StripeStatus }) {
  const byHand = !status.autoWebhook || Boolean(status.webhookError) || (status.connected && !status.hasWebhookSecret);
  return (
    <section aria-label="Setup guide" className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <details open={!status.ready}>
        <summary className="cursor-pointer text-sm font-semibold text-stone-950 dark:text-white">
          How to set up Stripe
        </summary>
        <ol className="mt-4 space-y-5">
          <IntegrationGuideStep number={1} title="Open your Stripe Dashboard" done={status.connected}>
            <p>
              Start in a sandbox (test mode), where nothing is charged. Repeat these steps with a live key once it works.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={2} title="Create a restricted key" done={status.connected}>
            <p>
              On the{' '}
              <a href={API_KEYS_URL} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                API keys page
              </a>
              , choose <strong>Create restricted key</strong>, name it StoneSuite and set only these:
            </p>
            <dl className="mt-1.5 divide-y divide-stone-100 rounded-lg border border-stone-200 dark:divide-stone-800 dark:border-stone-700">
              {PERMISSIONS.map(([resource, access]) => (
                <div key={resource} className="flex justify-between px-2.5 py-1">
                  <dt>{resource}</dt>
                  <dd className="font-semibold text-stone-950 dark:text-white">{access}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-1.5">
              Choose <strong>Create key</strong> and copy it straight away: Stripe will not show a live key again.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={3} title="Save the key here" done={status.connected}>
            <p>
              Paste it into <strong>Stripe secret key</strong> and choose <strong>Test and connect</strong>.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={4} title="Tell Stripe where to report payments" done={status.hasWebhookSecret}>
            {byHand ? (
              <StripeWebhookSteps status={status} />
            ) : (
              <p>StoneSuite sets up the webhook for you when you save the key. Nothing to do in Stripe.</p>
            )}
          </IntegrationGuideStep>
          <IntegrationGuideStep number={5} title="Try a test payment">
            <p>
              Send an invoice, open it and choose <strong>Open payment page</strong>. In test mode, pay with card{' '}
              <code>4242 4242 4242 4242</code>, any future expiry date and any CVC. The invoice turns Paid.
            </p>
          </IntegrationGuideStep>
        </ol>
      </details>
    </section>
  );
}
