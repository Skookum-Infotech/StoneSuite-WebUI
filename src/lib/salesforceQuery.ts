import { relativeTime } from '@/lib/recentRecordRoute';
import type {
  SalesforceCallbackParams,
  SalesforceLogEntry,
  SalesforceRecordResult,
  SalesforceRecordStatus,
  SalesforceSyncResult,
} from '@/types/salesforce';

/** React Query key for the tenant's Salesforce connection status. */
export const SALESFORCE_STATUS_KEY = ['salesforce-status'] as const;

/** React Query key for the Salesforce sync log. */
export const SALESFORCE_LOG_KEY = ['salesforce-log'] as const;

/** React Query key root for the per-record sync badge; a sync invalidates the whole root. */
export const SALESFORCE_RECORD_STATUS_KEY = ['salesforce-record-status'] as const;

/** React Query key root for the look at Salesforce made when a CRM page opens. */
export const SALESFORCE_PULL_KEY = ['salesforce-pull'] as const;

/** Query key roots of a CRM record's page and the lists it is in (see the CRM pages). */
export const CRM_RECORD_KEYS = [['crm-record'], ['crm-records']] as const;

/** How many log rows the activity list fetches. */
export const SALESFORCE_LOG_LIMIT = 50;

/** React Query mutation key of "Sync now", so its running state outlives the page. */
export const SALESFORCE_SYNC_KEY = ['salesforce-sync'] as const;

/**
 * Reads Salesforce's redirect back to the app: the code and state to hand to
 * the backend, or an error message. Salesforce sends `error` when the user
 * declines, and a missing field means the URL was not a Salesforce redirect.
 */
export function parseSalesforceCallback(
  search: string,
): { ok: true; params: SalesforceCallbackParams } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'Salesforce authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  if (!code || !state) {
    return { ok: false, message: 'This page is only reached from Salesforce. Start the connection again.' };
  }
  return { ok: true, params: { code, state } };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** One line saying what a "Sync now" did, and whether it needs attention. */
export function describeSalesforceSyncResult(r: SalesforceSyncResult): { kind: 'success' | 'warning'; text: string } {
  const parts: string[] = [];
  if (r.created) parts.push(`${r.created} created`);
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.received) parts.push(`${r.received} received from Salesforce`);
  if (r.imported) parts.push(`${plural(r.imported, 'new lead', 'new leads')} imported`);
  if (r.failed) parts.push(`${r.failed} failed`);
  if (r.skipped) parts.push(`${plural(r.skipped, 'record has', 'records have')} no email or name`);
  let text = parts.length ? `Salesforce sync: ${parts.join(', ')}.` : 'StoneSuite and Salesforce are already in step.';
  if (r.remaining) text += ` ${plural(r.remaining, 'more record', 'more records')} to send: run Sync now again.`;
  const kind = r.failed || r.remaining ? 'warning' : 'success';
  return { kind, text };
}

/** Salesforce's object-type ids, used in Lightning record URLs. */
const OBJECT_API_NAMES: Record<string, string> = { lead: 'Lead', account: 'Account', contact: 'Contact' };

/** The Salesforce Lightning page of one Lead, Account or Contact, or undefined
 * when it cannot be built. */
export function salesforceRecordUrl(
  instanceUrl: string | undefined,
  objectType: string,
  sfId: string | undefined,
): string | undefined {
  const apiName = OBJECT_API_NAMES[objectType];
  if (!instanceUrl || !apiName || !sfId) return undefined;
  return `${instanceUrl}/lightning/r/${apiName}/${encodeURIComponent(sfId)}/view`;
}

/** The Salesforce pages of one record: its Lead or, once converted, its Account and Contact. */
export function salesforceRecordLinks(
  instanceUrl: string | undefined,
  record: Pick<SalesforceRecordStatus, 'leadId' | 'accountId' | 'contactId'>,
): { objectType: string; url: string }[] {
  const ids = { lead: record.leadId, account: record.accountId, contact: record.contactId };
  return Object.entries(ids).flatMap(([objectType, id]) => {
    const url = salesforceRecordUrl(instanceUrl, objectType, id);
    return url ? [{ objectType, url }] : [];
  });
}

/** How the sync badge looks: in step, a problem, or nothing yet. */
export type SalesforceRecordTone = 'ok' | 'bad' | 'idle';

/** The badge's one-line label and tone for a record. `now` is injectable for tests. */
export function describeSalesforceRecord(
  record: Pick<SalesforceRecordStatus, 'state' | 'lastSyncedAt'>,
  now: Date = new Date(),
): { label: string; tone: SalesforceRecordTone } {
  switch (record.state) {
    case 'synced':
      return {
        label: record.lastSyncedAt ? `Salesforce: synced ${relativeTime(record.lastSyncedAt, now)}` : 'Salesforce: synced',
        tone: 'ok',
      };
    case 'failed':
      return { label: 'Salesforce: sync failed', tone: 'bad' };
    default:
      return { label: 'Not in Salesforce', tone: 'idle' };
  }
}

/** One line saying what sending one record did. */
export function describeSalesforceRecordResult(r: SalesforceRecordResult): string {
  if (r.received && r.action === 'unchanged') return 'Newer details from Salesforce were added here. There was nothing to send back.';
  const sent = {
    created: `Added to Salesforce as a ${r.stage.toLowerCase()}.`,
    updated: 'Updated in Salesforce.',
    unchanged: 'Salesforce already has the latest details.',
  }[r.action];
  const received = r.received ? ' Newer details from Salesforce were added here first.' : '';
  const leftOut = r.leftOut?.length
    ? ` Its ${r.leftOut.join(' and ').toLowerCase()} was left out: this Salesforce org does not list it.`
    : '';
  return sent + received + leftOut;
}

/** The headline of one log row. */
export function describeSalesforceLogEntry(e: SalesforceLogEntry): string {
  const pull = e.direction === 'pull';
  if (e.status === 'error') return pull ? 'Could not receive from Salesforce' : 'Could not send to Salesforce';
  if (e.status === 'skipped') return pull ? 'Salesforce change not applied' : 'Skipped';
  return pull ? 'Received from Salesforce' : 'Sent to Salesforce';
}
