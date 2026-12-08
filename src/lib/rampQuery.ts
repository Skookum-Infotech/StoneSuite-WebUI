import { relativeTime } from '@/lib/recentRecordRoute';
import type {
  RampBillState,
  RampCallbackParams,
  RampLogEntry,
  RampRecordEntity,
  RampRecordResult,
  RampRecordStatus,
  RampSyncResult,
} from '@/types/ramp';

/** React Query key for the tenant's Ramp connection status. */
export const RAMP_STATUS_KEY = ['ramp-status'] as const;

/** React Query key for the Ramp sync log. */
export const RAMP_LOG_KEY = ['ramp-log'] as const;

/** React Query key root for the per-record sync badge; a sync invalidates the whole root. */
export const RAMP_RECORD_STATUS_KEY = ['ramp-record-status'] as const;

/** React Query key for the look at Ramp made when a vendor bill page opens. */
export const RAMP_PULL_KEY = ['ramp-pull'] as const;

/** React Query key for the Ramp users who can own a vendor. */
export const RAMP_OWNERS_KEY = ['ramp-vendor-owners'] as const;

/** React Query mutation key of "Sync now", so its running state outlives the page. */
export const RAMP_SYNC_KEY = ['ramp-sync'] as const;

/** Query key roots of the Purchases records a sync can change. */
export const RAMP_RECORD_KEYS = [
  ['vendor-bill'],
  ['vendor-bills'],
  ['vendor-bill-payments'],
  ['vendor-payment'],
  ['vendor-payments'],
  ['vendor'],
  ['vendors'],
] as const;

/** How many log rows the activity list fetches. */
export const RAMP_LOG_LIMIT = 50;

/**
 * Reads Ramp's redirect back to the app: the code and state to hand to the backend,
 * or an error message. Ramp sends `error` when the user declines, and a missing
 * field means the URL was not a Ramp redirect.
 */
export function parseRampCallback(
  search: string,
): { ok: true; params: RampCallbackParams } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) return { ok: false, message: 'Ramp authorization was cancelled or denied.' };
  const code = q.get('code');
  const state = q.get('state');
  if (!code || !state) return { ok: false, message: 'This page is only reached from Ramp. Start the connection again.' };
  return { ok: true, params: { code, state } };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** One line saying what a "Sync now" did, and whether it needs attention. */
export function describeRampSyncResult(r: RampSyncResult): { kind: 'success' | 'warning'; text: string } {
  const parts: string[] = [];
  if (r.created) parts.push(`${plural(r.created, 'draft', 'drafts')} sent to Ramp`);
  if (r.updated) parts.push(`${r.updated} updated or linked`);
  if (r.imported) parts.push(`${plural(r.imported, 'bill', 'bills')} brought in`);
  if (r.failed) parts.push(`${r.failed} failed`);
  let text = parts.length
    ? `Ramp sync: ${parts.join(', ')}.`
    : `Ramp sync finished: nothing new to send or bring in (${plural(r.checked, 'open bill', 'open bills')} checked).`;
  if (r.remaining) text += ` ${plural(r.remaining, 'more bill', 'more bills')} to send: run Sync now again.`;
  return { kind: r.failed || r.remaining ? 'warning' : 'success', text };
}

/** How the sync badge looks: in step, a problem, or nothing yet. */
export type RampRecordTone = 'ok' | 'bad' | 'idle';

const BILL_STATE_LABELS: Record<RampBillState, string> = {
  pending: 'awaiting approval',
  approved: 'approved',
  paying: 'paying',
  payerror: 'payment failed',
  paid: 'paid',
  void: 'removed',
};

/** The badge's one-line label and tone for a record. `now` is injectable for tests. */
export function describeRampRecord(
  record: Pick<RampRecordStatus, 'state' | 'draft' | 'rampState' | 'lastSyncedAt'>,
  now: Date = new Date(),
): { label: string; tone: RampRecordTone } {
  if (record.state === 'failed') return { label: 'Ramp: needs attention', tone: 'bad' };
  if (record.state === 'not_synced') return { label: 'Not in Ramp', tone: 'idle' };
  if (record.draft) return { label: 'Ramp: draft', tone: 'ok' };
  if (record.rampState) return { label: `Ramp: ${BILL_STATE_LABELS[record.rampState]}`, tone: 'ok' };
  return {
    label: record.lastSyncedAt ? `Ramp: synced ${relativeTime(record.lastSyncedAt, now)}` : 'Ramp: synced',
    tone: 'ok',
  };
}

/** What a record's badge says about it, in a sentence. */
export function explainRampRecord(
  entityType: RampRecordEntity,
  record: Pick<RampRecordStatus, 'state' | 'draft' | 'origin'>,
): string {
  const bill = entityType === 'vendor_bill';
  if (record.state === 'failed') return 'Something needs your attention.';
  if (record.state === 'not_synced') {
    return bill
      ? 'This bill is not in Ramp. A bill goes there once it is approved and before anything is paid on it.'
      : 'This vendor is not in Ramp yet. Ramp needs an email to add it.';
  }
  if (!bill) return 'This vendor is linked to a vendor in Ramp.';
  if (record.origin === 'ramp') return 'This bill was made in Ramp, so its amounts and status follow Ramp.';
  return record.draft
    ? 'This bill is a draft in Ramp. Nothing is paid until someone submits and approves it there.'
    : 'This bill was sent from StoneSuite and is now handled in Ramp. Its payment comes back here.';
}

/** One line saying what syncing one record did. */
export function describeRampRecordResult(entityType: RampRecordEntity, r: RampRecordResult): string {
  const vendor = entityType === 'vendor';
  switch (r.action) {
    case 'created':
      return vendor ? 'Added the vendor to Ramp.' : 'Sent to Ramp as a draft.';
    case 'updated':
      return vendor ? "Set the vendor's state in Ramp." : 'Updated the draft in Ramp.';
    case 'linked':
      return vendor ? 'The vendor is linked to Ramp.' : 'Linked to the bill Ramp already had.';
    default:
      return 'Checked with Ramp: there was nothing to send.';
  }
}

/** The headline of one log row. */
export function describeRampLogEntry(e: Pick<RampLogEntry, 'objectType' | 'direction' | 'status'>): string {
  const what = e.objectType === 'vendor' ? 'Vendor' : 'Vendor bill';
  if (e.status === 'error') {
    return e.direction === 'pull' ? `${what}: needs attention` : `${what}: could not send to Ramp`;
  }
  if (e.status === 'skipped') return `${what}: skipped`;
  return e.direction === 'pull' ? `${what}: received from Ramp` : `${what}: sent to Ramp`;
}

/** The StoneSuite page of a log row's record, or undefined when none was made here. */
export function rampLogRecordPath(e: Pick<RampLogEntry, 'objectType' | 'localId'>): string | undefined {
  if (!e.localId) return undefined;
  const section = e.objectType === 'vendor' ? 'vendor' : 'vendor_bill';
  return `/purchases/${section}/${encodeURIComponent(e.localId)}`;
}

/** A record's Ramp page, only when it really is a web address. */
export function rampPageUrl(url: string | undefined): string | undefined {
  return url?.startsWith('https://') ? url : undefined;
}
