import { describe, expect, it } from 'vitest';
import type { QuickBooksLogEntry } from '@/types/quickbooks';
import {
  attentionCountsByEntity,
  describeRecordSync,
  describeRecordSyncOutcome,
  entityLabel,
  type AttentionItem,
  describeLogEntry,
  parseQuickBooksCallback,
  ACTIVITY_PAGE_SIZE,
  pageCount,
  pageSlice,
  splitActivityLog,
  summarizeCustomerSync,
  summarizeSync,
} from './quickbooksQuery';

let nextId = 1000;
/** Builds log rows newest-first when listed in that order: ids fall as the list goes on. */
function row(over: Partial<QuickBooksLogEntry>): QuickBooksLogEntry {
  nextId -= 1;
  return {
    id: nextId,
    entityType: 'customer',
    direction: 'push',
    status: 'ok',
    message: 'Sent X',
    createdAt: '2026-11-27T08:00:00Z',
    ...over,
  };
}

describe('splitActivityLog', () => {
  it('keeps every row, newest first, as recent activity for paging', () => {
    const entries = Array.from({ length: ACTIVITY_PAGE_SIZE + 5 }, () => row({}));
    const { recent, attention } = splitActivityLog(entries);
    expect(recent).toEqual(entries);
    expect(attention).toEqual([]);
  });

  it('leaves a failure someone cleared out of Needs attention but still in recent activity', () => {
    const cleared = row({ status: 'error', message: 'Skipped X', dismissed: true });
    const live = row({ status: 'error', message: 'Skipped Y' });
    const { attention, recent } = splitActivityLog([live, cleared]);
    expect(attention).toEqual([{ entry: live, count: 1 }]);
    expect(recent).toContain(cleared);
  });

  it('surfaces an old skip that a big sync pushed far down the log', () => {
    const skip = row({ status: 'error', direction: 'pull', qboId: '6', message: 'Skipped Dylan: no email' });
    const imports = Array.from({ length: 30 }, (_, i) => row({ direction: 'pull', qboId: `q${i}` }));
    const { attention } = splitActivityLog([...imports, skip]);
    expect(attention).toEqual([{ entry: skip, count: 1 }]);
  });

  it('folds a failure that repeats on every sync into one item with a count', () => {
    const fail = (): QuickBooksLogEntry => row({ status: 'error', localId: 'u1', message: 'Child: 6150' });
    const { attention } = splitActivityLog([fail(), row({}), fail(), fail()]);
    expect(attention).toHaveLength(1);
    expect(attention[0].count).toBe(3);
    expect(attention[0].entry.id).toBeGreaterThan(nextId); // the newest occurrence is the one shown
  });

  it.each([
    ['same StoneSuite id', { localId: 'u1' }, { localId: 'u1' }],
    ['same QuickBooks id', { qboId: '6' }, { qboId: '6', localId: 'new' }],
  ])('drops a failure that a newer success resolved (%s)', (_name, okIds, errIds) => {
    const ok = row({ status: 'ok', ...okIds });
    const err = row({ status: 'error', message: 'Skipped', ...errIds });
    expect(splitActivityLog([ok, err]).attention).toEqual([]);
  });

  it('keeps a failure whose success is for a different customer', () => {
    const ok = row({ status: 'ok', localId: 'other' });
    const err = row({ status: 'error', localId: 'u1', message: 'Skipped' });
    expect(splitActivityLog([ok, err]).attention).toHaveLength(1);
  });

  it('keeps a failure that is newer than the success for the same customer', () => {
    const err = row({ status: 'error', localId: 'u1', message: 'Failed again' });
    const ok = row({ status: 'ok', localId: 'u1' });
    expect(splitActivityLog([err, ok]).attention).toHaveLength(1);
  });

  it('handles an empty log', () => {
    expect(splitActivityLog([])).toEqual({ attention: [], recent: [] });
  });
});

describe('paging', () => {
  const rows = Array.from({ length: 20 }, (_, i) => i);

  it.each([
    [20, 3],
    [8, 1],
    [9, 2],
    [0, 1],
  ])('%i rows make %i pages', (total, want) => {
    expect(pageCount(total, ACTIVITY_PAGE_SIZE)).toBe(want);
  });

  it('slices a page and keeps the order', () => {
    expect(pageSlice(rows, 0, 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pageSlice(rows, 2, 8)).toEqual([16, 17, 18, 19]);
  });

  it('clamps a page that no longer exists to the last one, and a negative page to the first', () => {
    expect(pageSlice(rows, 9, 8)).toEqual([16, 17, 18, 19]);
    expect(pageSlice(rows, -3, 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pageSlice([], 4, 8)).toEqual([]);
  });
});

describe('entityLabel', () => {
  it.each([
    ['invoice', 'Invoices'],
    ['credit_memo', 'Credit memos'],
    ['vendor_bill', 'Vendor bill'],
    ['', 'Other'],
  ])('%s -> %s', (type, want) => {
    expect(entityLabel(type)).toBe(want);
  });
});

describe('attentionCountsByEntity', () => {
  const item = (entityType: string): AttentionItem => ({ entry: row({ entityType, status: 'error' }), count: 1 });

  it('counts per entity type, biggest first', () => {
    const got = attentionCountsByEntity([item('payment'), item('invoice'), item('invoice'), item('invoice'), item('payment')]);
    expect(got).toEqual([
      { entityType: 'invoice', count: 3 },
      { entityType: 'payment', count: 2 },
    ]);
  });

  it('is empty for no items', () => {
    expect(attentionCountsByEntity([])).toEqual([]);
  });
});

describe('summarizeCustomerSync', () => {
  const none = { sent: 0, received: 0, imported: 0, linked: 0, skipped: 0, failed: 0 };

  it.each([
    [none, 'Customers are already in step.'],
    [{ ...none, sent: 12, received: 3, skipped: 1 }, '12 sent, 3 received, 1 skipped'],
    [{ ...none, imported: 2, linked: 5 }, '2 imported as Draft, 5 linked'],
    [{ ...none, failed: 1 }, '1 failed'],
  ])('%j -> %s', (result, want) => {
    expect(summarizeCustomerSync(result)).toBe(want);
  });
});

describe('summarizeSync for a whole run', () => {
  const none = { sent: 0, received: 0, imported: 0, linked: 0, skipped: 0, failed: 0 };

  it.each([
    [none, 'Everything is already in step.'],
    [{ ...none, sent: 4, received: 2, skipped: 1 }, '4 sent, 2 received, 1 skipped'],
  ])('%j -> %s', (result, want) => {
    expect(summarizeSync(result, 'Everything')).toBe(want);
  });
});

describe('describeLogEntry', () => {
  it.each([
    [{ direction: 'check', entityType: 'company' }, 'Checked connection'],
    [{ direction: 'push', entityType: 'customer' }, 'Sent customer'],
    [{ direction: 'pull', entityType: 'invoice' }, 'Received invoice'],
  ])('%j -> %s', (entry, want) => {
    expect(describeLogEntry(entry)).toBe(want);
  });
});

describe('parseQuickBooksCallback', () => {
  const cases: { name: string; search: string; ok: boolean; message?: RegExp }[] = [
    { name: 'full redirect', search: '?code=c&state=s&realmId=123', ok: true },
    { name: 'user denied', search: '?error=access_denied&state=s', ok: false, message: /cancelled or denied/ },
    { name: 'missing code', search: '?state=s&realmId=1', ok: false, message: /only reached from QuickBooks/ },
    { name: 'missing realm', search: '?code=c&state=s', ok: false, message: /only reached from QuickBooks/ },
    { name: 'empty', search: '', ok: false, message: /only reached from QuickBooks/ },
  ];

  it.each(cases)('$name', ({ search, ok, message }) => {
    const result = parseQuickBooksCallback(search);
    expect(result.ok).toBe(ok);
    if (result.ok) {
      expect(result.params).toEqual({ code: 'c', state: 's', realmId: '123' });
    } else {
      expect(result.message).toMatch(message as RegExp);
    }
  });
});

describe('summarizeSync for items', () => {
  const none = { sent: 0, received: 0, imported: 0, linked: 0, skipped: 0, failed: 0 };

  it.each([
    [none, 'Items are already in step.'],
    [{ ...none, imported: 2, sent: 1 }, '1 sent, 2 imported'],
  ])('%j -> %s', (result, want) => {
    expect(summarizeSync(result, 'Items')).toBe(want);
  });
});

describe('summarizeSync for invoices and payments', () => {
  const none = { sent: 0, received: 0, imported: 0, linked: 0, skipped: 0, failed: 0 };

  it.each([
    ['Invoices' as const, none, 'Invoices are already in step.'],
    ['Invoices' as const, { ...none, sent: 3, imported: 1, skipped: 2 }, '3 sent, 1 imported, 2 skipped'],
    ['Payments' as const, none, 'Payments are already in step.'],
    ['Payments' as const, { ...none, received: 2, failed: 1 }, '2 received, 1 failed'],
    ['Credit memos' as const, none, 'Credit memos are already in step.'],
    ['Credit memos' as const, { ...none, sent: 1, linked: 2 }, '1 sent, 2 linked'],
    ['Refunds' as const, none, 'Refunds are already in step.'],
    ['Refunds' as const, { ...none, sent: 2, imported: 1 }, '2 sent, 1 imported'],
  ])('%s %j -> %s', (noun, result, want) => {
    expect(summarizeSync(result, noun)).toBe(want);
  });
});

describe('describeRecordSyncOutcome', () => {
  it.each([
    [{ state: 'synced' as const }, 'success', 'Synced with QuickBooks.'],
    [{ state: 'failed' as const, message: 'Skipped X: no email' }, 'warning', 'Skipped X: no email'],
    [{ state: 'failed' as const }, 'warning', 'The sync did not go through.'],
    [{ state: 'not_synced' as const, message: 'Send the invoice first' }, 'info', 'Send the invoice first'],
    [{ state: 'not_synced' as const }, 'info', 'Nothing was sent. Drafts and records still awaiting approval are not sent to QuickBooks.'],
    [null, 'success', 'Sync finished.'],
  ])('%j -> %s', (record, kind, text) => {
    expect(describeRecordSyncOutcome(record)).toEqual({ kind, text });
  });
});

describe('describeRecordSync', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  it.each([
    [{ state: 'synced' as const, lastSyncedAt: '2026-12-01T11:55:00Z' }, 'Synced 5m ago', 'ok'],
    [{ state: 'synced' as const, lastSyncedAt: '2026-12-01T11:59:40Z' }, 'Synced just now', 'ok'],
    [{ state: 'synced' as const, lastSyncedAt: '2026-11-30T12:00:00Z' }, 'Synced 1d ago', 'ok'],
    [{ state: 'synced' as const }, 'Synced', 'ok'],
    [{ state: 'failed' as const, lastSyncedAt: '2026-12-01T11:55:00Z' }, 'Sync failed', 'bad'],
    [{ state: 'not_synced' as const }, 'Not in QuickBooks', 'idle'],
  ])('%j -> %s', (record, label, tone) => {
    expect(describeRecordSync(record, now)).toEqual({ label, tone });
  });
});
