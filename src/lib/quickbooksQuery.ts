import { relativeTime } from '@/lib/recentRecordRoute';
import type { QuickBooksCustomerSyncResult, QuickBooksLogEntry, QuickBooksRecordStatus } from '@/types/quickbooks';

/** React Query key for the tenant's QuickBooks connection status. */
export const QUICKBOOKS_STATUS_KEY = ['quickbooks-status'] as const;

/** React Query key root for the per-record sync badge; a sync invalidates the whole root. */
export const QUICKBOOKS_RECORD_STATUS_KEY = ['quickbooks-record-status'] as const;

/** How the sync badge looks: green for in step, red for a problem, grey for nothing yet. */
export type RecordSyncTone = 'ok' | 'bad' | 'idle';

/** The badge's one-line label and colour for a record. `now` is injectable for tests. */
export function describeRecordSync(
  record: Pick<QuickBooksRecordStatus, 'state' | 'lastSyncedAt'>,
  now: Date = new Date(),
): { label: string; tone: RecordSyncTone } {
  switch (record.state) {
    case 'synced':
      return {
        label: record.lastSyncedAt ? `Synced ${relativeTime(record.lastSyncedAt, now)}` : 'Synced',
        tone: 'ok',
      };
    case 'failed':
      return { label: 'Sync failed', tone: 'bad' };
    default:
      return { label: 'Not in QuickBooks', tone: 'idle' };
  }
}

/** What to tell the person after one record was synced on its own. */
export interface RecordSyncOutcome {
  kind: 'success' | 'warning' | 'info';
  text: string;
}

const OUTCOME_SYNCED = 'Synced with QuickBooks.';
const OUTCOME_FAILED = 'The sync did not go through.';
const OUTCOME_NOT_SENT = 'Nothing was sent. Drafts and records still awaiting approval are not sent to QuickBooks.';

/** The message for a record's own sync, from where the record stands afterwards. */
export function describeRecordSyncOutcome(record: Pick<QuickBooksRecordStatus, 'state' | 'message'> | null): RecordSyncOutcome {
  switch (record?.state) {
    case 'synced':
      return { kind: 'success', text: OUTCOME_SYNCED };
    case 'failed':
      return { kind: 'warning', text: record.message || OUTCOME_FAILED };
    case 'not_synced':
      return { kind: 'info', text: record.message || OUTCOME_NOT_SENT };
    default:
      return { kind: 'success', text: 'Sync finished.' };
  }
}

/** React Query key for the QuickBooks recent-activity list. */
export const QUICKBOOKS_LOG_KEY = ['quickbooks-sync-log'] as const;

/** Rows asked of the server for the activity list (its maximum), so older problems stay findable. */
export const LOG_FETCH_LIMIT = 100;

/** Rows per page in both activity panels, so the two stay the same height. */
export const ACTIVITY_PAGE_SIZE = 8;

/** A failure or skip still waiting for attention; `count` is how many times it was logged. */
export interface AttentionItem {
  entry: QuickBooksLogEntry;
  count: number;
}

/** The ids that tie a log row to a customer: its StoneSuite id and its QuickBooks id. */
function logKeys(e: QuickBooksLogEntry): string[] {
  return [e.localId ? `local:${e.localId}` : '', e.qboId ? `qbo:${e.qboId}` : ''].filter(Boolean);
}

/**
 * Splits the log (newest first) into what needs a person and what happened. A failed
 * or skipped row needs attention until a newer successful row exists for the same
 * record, or until someone clears it (`dismissed`); identical messages are folded into
 * one item with a count, so a problem that repeats on every sync is shown once instead
 * of burying everything else. `recent` is every row, newest first, for paging.
 */
export function splitActivityLog(entries: QuickBooksLogEntry[]): {
  attention: AttentionItem[];
  recent: QuickBooksLogEntry[];
} {
  const resolved = new Set<string>();
  const byMessage = new Map<string, AttentionItem>();
  for (const e of entries) {
    if (e.status === 'ok') {
      logKeys(e).forEach((k) => resolved.add(k));
      continue;
    }
    if (e.dismissed || logKeys(e).some((k) => resolved.has(k))) continue;
    const key = e.message ?? '';
    const seen = byMessage.get(key);
    if (seen) seen.count += 1;
    else byMessage.set(key, { entry: e, count: 1 });
  }
  return { attention: [...byMessage.values()], recent: entries };
}

/** How many pages `total` rows make at `size` per page; an empty list is still one page. */
export function pageCount(total: number, size: number = ACTIVITY_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

/** The rows on one page. A page past the end (the list shrank) is clamped to the last. */
export function pageSlice<T>(items: T[], page: number, size: number = ACTIVITY_PAGE_SIZE): T[] {
  const last = pageCount(items.length, size) - 1;
  const at = Math.min(Math.max(page, 0), last);
  return items.slice(at * size, (at + 1) * size);
}

/** Plain-words names for the sync log's entity types. */
const ENTITY_LABELS: Record<string, string> = {
  customer: 'Customers',
  item: 'Items',
  invoice: 'Invoices',
  payment: 'Payments',
  credit_memo: 'Credit memos',
  refund: 'Refunds',
  credit_application: 'Credit applications',
  company: 'Connection',
};

/** "credit_memo" -> "Credit memos"; an unknown type is shown in sentence case rather than raw. */
export function entityLabel(entityType: string): string {
  const known = ENTITY_LABELS[entityType];
  if (known) return known;
  const words = entityType.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Other';
}

/** How many attention items each entity type has, biggest first (ties keep first-seen order). */
export function attentionCountsByEntity(items: AttentionItem[]): { entityType: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { entry } of items) counts.set(entry.entityType, (counts.get(entry.entityType) ?? 0) + 1);
  return [...counts.entries()].map(([entityType, count]) => ({ entityType, count })).sort((a, b) => b.count - a.count);
}

/** Plain-words label for one sync log row, e.g. "Checked connection" or "Pushed customer". */
export function describeLogEntry(e: { direction: string; entityType: string }): string {
  if (e.direction === 'check') return 'Checked connection';
  const verb = e.direction === 'push' ? 'Sent' : 'Received';
  return `${verb} ${e.entityType}`;
}

/** What a sync is about, for the "already in step" wording. "Everything" is a whole run. */
export type SyncNoun = 'Customers' | 'Items' | 'Invoices' | 'Payments' | 'Credit memos' | 'Refunds' | 'Everything';

/**
 * One-line summary of a customer, item, invoice, payment, credit memo or refund sync for the toast, e.g.
 * "12 sent, 3 received, 1 skipped". Zero counts are left out; a run that did nothing
 * says so. Imported customers arrive as Drafts; everything else is simply imported.
 */
export function summarizeSync(r: QuickBooksCustomerSyncResult, noun: SyncNoun = 'Customers'): string {
  const parts: [number, string][] = [
    [r.sent, 'sent'],
    [r.received, 'received'],
    [r.imported, noun === 'Customers' ? 'imported as Draft' : 'imported'],
    [r.linked, 'linked'],
    [r.skipped, 'skipped'],
    [r.failed, 'failed'],
  ];
  const shown = parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
  if (shown.length) return shown.join(', ');
  // "Everything is", but "Customers are".
  return `${noun} ${noun === 'Everything' ? 'is' : 'are'} already in step.`;
}

/** summarizeSync for customers. */
export function summarizeCustomerSync(r: QuickBooksCustomerSyncResult): string {
  return summarizeSync(r, 'Customers');
}

export interface QuickBooksCallbackQuery {
  code: string;
  state: string;
  realmId: string;
}

/**
 * Reads what Intuit appended to the redirect URL. Returns the params to post
 * to the backend, or an error message: Intuit sends `error` when the user
 * declines, and a missing field means the URL was not an Intuit redirect.
 */
export function parseQuickBooksCallback(
  search: string,
): { ok: true; params: QuickBooksCallbackQuery } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'QuickBooks authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  const realmId = q.get('realmId');
  if (!code || !state || !realmId) {
    return { ok: false, message: 'This page is only reached from QuickBooks. Start the connection again.' };
  }
  return { ok: true, params: { code, state, realmId } };
}
