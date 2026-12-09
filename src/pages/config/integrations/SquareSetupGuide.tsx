import type { SquareStatus } from '@/types/square';
import { IntegrationGuideStep } from './IntegrationGuideStep';
import { SquareWebhookSteps } from './SquareWebhookSteps';

const DEVELOPER_URL = 'https://developer.squareup.com/apps';

/** The whole setup, in order, from the Square Developer Console to a first test payment. */
export function SquareSetupGuide({ status }: { status: SquareStatus }) {
  const byHand = !status.autoWebhook || Boolean(status.webhookError) || (status.connected && !status.hasWebhookKey);
  return (
    <section aria-label="Setup guide" className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <details open={!status.ready}>
        <summary className="cursor-pointer text-sm font-semibold text-stone-950 dark:text-white">
          How to set up Square
        </summary>
        <ol className="mt-4 space-y-5">
          <IntegrationGuideStep number={1} title="Open the Square Developer Console" done={status.connected}>
            <p>
              Sign in at the{' '}
              <a href={DEVELOPER_URL} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                Developer Console
              </a>{' '}
              and create an application (or open yours). Start in the <strong>Sandbox</strong>, where nothing is charged.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={2} title="Copy the access token" done={status.connected}>
            <p>
              Open <strong>Credentials</strong>, pick Sandbox or Production, and copy the <strong>Access token</strong>.
              It needs permission to manage payment links, orders and payments.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={3} title="Save the token here" done={status.connected}>
            <p>
              Choose the same environment, paste the token and choose <strong>Test and connect</strong>. If your account has
              several locations you will choose the one that takes the money.
            </p>
          </IntegrationGuideStep>
          <IntegrationGuideStep number={4} title="Tell Square where to report payments" done={status.hasWebhookKey}>
            {byHand ? (
              <SquareWebhookSteps status={status} />
            ) : (
              <p>StoneSuite sets up the webhook for you when you save the token. Nothing to do in Square.</p>
            )}
          </IntegrationGuideStep>
          <IntegrationGuideStep number={5} title="Try a test payment">
            <p>
              Send an invoice, open it and choose <strong>Open payment page</strong> for Square. In the sandbox, pay with
              card <code>4111 1111 1111 1111</code>, any future expiry date, any CVV and postal code. The invoice turns
              Paid.
            </p>
          </IntegrationGuideStep>
        </ol>
      </details>
    </section>
  );
}
