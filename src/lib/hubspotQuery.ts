import { relativeTime } from '@/lib/recentRecordRoute';
import type {
  HubSpotCallbackParams,
  HubSpotLogEntry,
  HubSpotRecordStatus,
  HubSpotStatus,
  HubSpotSyncResult,
} from '@/types/hubspot';

/** React Query key for the tenant's HubSpot connection status. */
export const HUBSPOT_STATUS_KEY = ['hubspot-status'] as const;

/**
 * Reads HubSpot's redirect back to the app: the code and state to hand to the
 * backend, or an error message. HubSpot sends `error` when the user declines, and
 * a missing field means the URL was not a HubSpot redirect.
 */
export function parseHubSpotCallback(
  search: string,
): { ok: true; params: HubSpotCallbackParams } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'HubSpot authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  if (!code || !state) {
    return { ok: false, message: 'This page is only reached from HubSpot. Start the connection again.' };
  }
  return { ok: true, params: { code, state } };
}

/** React Query key root for the per-record sync badge; a sync invalidates the whole root. */
export const HUBSPOT_RECORD_STATUS_KEY = ['hubspot-record-status'] as const;

/** How the sync badge looks: in step, a problem, or nothing yet. */
export type HubSpotRecordTone = 'ok' | 'bad' | 'idle';

/** The badge's one-line label and tone for a record. `now` is injectable for tests. */
export function describeHubSpotRecord(
  record: Pick<HubSpotRecordStatus, 'state' | 'lastSyncedAt'>,
  now: Date = new Date(),
): { label: string; tone: HubSpotRecordTone } {
  switch (record.state) {
    case 'synced':
      return {
        label: record.lastSyncedAt ? `HubSpot: synced ${relativeTime(record.lastSyncedAt, now)}` : 'HubSpot: synced',
        tone: 'ok',
      };
    case 'failed':
      return { label: 'HubSpot: sync failed', tone: 'bad' };
    default:
      return { label: 'Not in HubSpot', tone: 'idle' };
  }
}

/** React Query key for the HubSpot sync log. */
export const HUBSPOT_LOG_KEY = ['hubspot-log'] as const;

/** How many log rows the activity list fetches. */
export const HUBSPOT_LOG_LIMIT = 50;

/** HubSpot's CRM object type ids, used in record URLs. */
const OBJECT_TYPE_IDS: Record<string, string> = { contact: '0-1', company: '0-2' };

/** The HubSpot page of one contact or company, or undefined when it cannot be built. */
export function hubspotRecordUrl(hubId: number | undefined, objectType: string, hsId: string | undefined): string | undefined {
  const typeId = OBJECT_TYPE_IDS[objectType];
  if (!hubId || !typeId || !hsId) return undefined;
  return `https://app.hubspot.com/contacts/${hubId}/record/${typeId}/${encodeURIComponent(hsId)}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** One line saying what a "Sync now" did, and whether it needs attention. */
export function describeSyncResult(r: HubSpotSyncResult): { kind: 'success' | 'warning'; text: string } {
  const parts: string[] = [];
  if (r.created) parts.push(`${r.created} created`);
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.received) parts.push(`${r.received} received from HubSpot`);
  if (r.failed) parts.push(`${r.failed} failed`);
  if (r.skipped) parts.push(`${plural(r.skipped, 'record has', 'records have')} no email or name`);
  let text = parts.length ? `HubSpot sync: ${parts.join(', ')}.` : 'HubSpot is already up to date.';
  if (r.remaining) text += ` ${plural(r.remaining, 'more record', 'more records')} to send: run Sync now again.`;
  const kind = r.failed || r.remaining || !r.customFields ? 'warning' : 'success';
  return { kind, text };
}

/** The headline of one log row. */
export function describeLogEntry(e: HubSpotLogEntry): string {
  if (e.objectType === 'setup') return 'StoneSuite fields in HubSpot';
  const pull = e.direction === 'pull';
  if (e.status === 'error') return pull ? 'Could not receive from HubSpot' : 'Could not send to HubSpot';
  if (e.status === 'skipped') return pull ? 'HubSpot change not applied' : 'Skipped';
  return pull ? 'Received from HubSpot' : 'Sent to HubSpot';
}

/** React Query mutation key of "Sync now", so its running state outlives the page. */
export const HUBSPOT_SYNC_KEY = ['hubspot-sync'] as const;

/**
 * Whether to ask for a reconnect to grant the schema permission. What the last sync
 * did since this connection was made wins over the granted-scope list, which HubSpot
 * does not always report in full: a "StoneSuite fields" skip proves it is still
 * missing, a successful push without one proves it is not. With no sync yet, the
 * scope list decides.
 */
export function needsSchemaReconnect(status: HubSpotStatus, log: HubSpotLogEntry[]): boolean {
  const since = status.connectedAt ? Date.parse(status.connectedAt) : 0;
  const recent = log.filter((e) => Date.parse(e.createdAt) >= since);
  if (recent.some((e) => e.objectType === 'setup' && e.status === 'skipped')) return true;
  if (recent.some((e) => e.objectType === 'contact' && e.direction === 'push' && e.status === 'ok')) return false;
  return (status.missingScopes ?? []).length > 0;
}
