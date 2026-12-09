import type { SquareStatus } from '@/types/square';
import { IntegrationCopyValue } from './IntegrationCopyValue';

const DEVELOPER_URL = 'https://developer.squareup.com/apps';
const LINK = 'font-semibold underline underline-offset-2';

/** Adding the webhook in Square by hand, for when StoneSuite cannot do it. */
export function SquareWebhookSteps({ status }: { status: SquareStatus }) {
  return (
    <ul className="mt-1 list-disc space-y-2 pl-4">
      <li>
        Open your application in the{' '}
        <a href={DEVELOPER_URL} target="_blank" rel="noreferrer" className={LINK}>Square Developer Console</a>, pick
        the same environment, and choose <strong>Webhooks</strong> then <strong>Subscriptions</strong> then{' '}
        <strong>Add subscription</strong>.
      </li>
      <li>
        Paste this as the Notification URL (it must match exactly):
        <IntegrationCopyValue value={status.webhookUrl} label="webhook address" />
      </li>
      <li>
        Subscribe to the event <IntegrationCopyValue value="payment.updated" label="event name" />
      </li>
      <li>
        Save, then choose <strong>Show</strong> beside <em>Signature key</em>, copy it, and save it here as the webhook
        signature key.
      </li>
    </ul>
  );
}
