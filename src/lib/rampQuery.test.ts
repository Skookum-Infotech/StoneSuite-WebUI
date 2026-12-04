import { describe, expect, it } from 'vitest';
import {
  describeRampLogEntry,
  describeRampRecord,
  describeRampRecordResult,
  describeRampSyncResult,
  explainRampRecord,
  parseRampCallback,
  rampLogRecordPath,
  rampPageUrl,
} from './rampQuery';

describe('parseRampCallback', () => {
  it('passes the code and state through', () => {
    expect(parseRampCallback('?code=abc&state=xyz')).toEqual({ ok: true, params: { code: 'abc', state: 'xyz' } });
  });

  it.each([
    ['?error=access_denied&state=xyz', /cancelled or denied/],
    ['?code=abc', /only reached from Ramp/],
    ['', /only reached from Ramp/],
  ])('refuses %s', (search, message) => {
    const got = parseRampCallback(search);
    expect(got.ok).toBe(false);
    if (!got.ok) expect(got.message).toMatch(message);
  });
});

describe('describeRampSyncResult', () => {
  const none = { created: 0, updated: 0, imported: 0, checked: 0, failed: 0, remaining: 0 };

  it.each([
    [{ ...none, checked: 1 }, 'success', 'Ramp sync finished: nothing new to send or bring in (1 open bill checked).'],
    [{ ...none, created: 1, imported: 2 }, 'success', 'Ramp sync: 1 draft sent to Ramp, 2 bills brought in.'],
    [{ ...none, updated: 3, failed: 1 }, 'warning', 'Ramp sync: 3 updated or linked, 1 failed.'],
    [
      { ...none, created: 100, remaining: 5 },
      'warning',
      'Ramp sync: 100 drafts sent to Ramp. 5 more bills to send: run Sync now again.',
    ],
  ])('%j', (result, kind, text) => {
    expect(describeRampSyncResult(result)).toEqual({ kind, text });
  });
});

describe('describeRampRecord', () => {
  it.each([
    [{ state: 'failed' as const, rampState: 'paid' as const }, 'Ramp: needs attention', 'bad'],
    [{ state: 'not_synced' as const }, 'Not in Ramp', 'idle'],
    [{ state: 'synced' as const, draft: true }, 'Ramp: draft', 'ok'],
    [{ state: 'synced' as const, rampState: 'pending' as const }, 'Ramp: awaiting approval', 'ok'],
    [{ state: 'synced' as const, rampState: 'paying' as const }, 'Ramp: paying', 'ok'],
    [{ state: 'synced' as const }, 'Ramp: synced', 'ok'],
  ])('%j -> %s', (record, label, tone) => {
    expect(describeRampRecord(record)).toEqual({ label, tone });
  });
});

describe('explainRampRecord', () => {
  it('tells a bill made in Ramp from a draft sent from here', () => {
    expect(explainRampRecord('vendor_bill', { state: 'synced', origin: 'ramp' })).toMatch(/made in Ramp/);
    expect(explainRampRecord('vendor_bill', { state: 'synced', origin: 'stonesuite', draft: true })).toMatch(/draft/);
  });

  it('says what a vendor needs', () => {
    expect(explainRampRecord('vendor', { state: 'not_synced' })).toMatch(/email/);
  });
});

describe('describeRampRecordResult', () => {
  it.each([
    ['vendor_bill' as const, 'created' as const, 'Sent to Ramp as a draft.'],
    ['vendor' as const, 'created' as const, 'Added the vendor to Ramp.'],
    ['vendor_bill' as const, 'unchanged' as const, 'Checked with Ramp: there was nothing to send.'],
  ])('%s %s', (entity, action, text) => {
    expect(describeRampRecordResult(entity, { action, rampId: 'x' })).toBe(text);
  });
});

describe('log rows', () => {
  it('names the record and what happened', () => {
    expect(describeRampLogEntry({ objectType: 'bill', direction: 'pull', status: 'error' })).toBe(
      'Vendor bill: needs attention',
    );
    expect(describeRampLogEntry({ objectType: 'vendor', direction: 'push', status: 'ok' })).toBe('Vendor: sent to Ramp');
  });

  it('links to the StoneSuite record when there is one', () => {
    expect(rampLogRecordPath({ objectType: 'bill', localId: 'b1' })).toBe('/purchases/vendor_bill/b1');
    expect(rampLogRecordPath({ objectType: 'vendor', localId: 'v1' })).toBe('/purchases/vendor/v1');
    expect(rampLogRecordPath({ objectType: 'bill' })).toBeUndefined();
  });
});

describe('rampPageUrl', () => {
  it.each([
    ['https://demo.ramp.com/bills/1', 'https://demo.ramp.com/bills/1'],
    ['javascript:alert(1)', undefined],
    [undefined, undefined],
  ])('%s', (url, want) => {
    expect(rampPageUrl(url)).toBe(want);
  });
});
