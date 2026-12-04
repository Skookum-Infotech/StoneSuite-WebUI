import { describe, expect, it } from 'vitest';
import {
  describeSalesforceLogEntry,
  describeSalesforceRecord,
  describeSalesforceRecordResult,
  describeSalesforceSyncResult,
  parseSalesforceCallback,
  salesforceRecordLinks,
  salesforceRecordUrl,
} from './salesforceQuery';

describe('parseSalesforceCallback', () => {
  it('reads the code and state', () => {
    expect(parseSalesforceCallback('?code=c&state=s')).toEqual({ ok: true, params: { code: 'c', state: 's' } });
  });

  it.each([
    ['?error=access_denied&state=s', /cancelled or denied/],
    ['?state=s', /only reached from Salesforce/],
    ['?code=c', /only reached from Salesforce/],
  ])('rejects %s', (search, message) => {
    const result = parseSalesforceCallback(search);
    expect(result.ok ? '' : result.message).toMatch(message);
  });
});

describe('salesforceRecordUrl', () => {
  it.each([
    ['https://x.my.salesforce.com', 'lead', '00Q1', 'https://x.my.salesforce.com/lightning/r/Lead/00Q1/view'],
    ['https://x.my.salesforce.com', 'contact', '0031', 'https://x.my.salesforce.com/lightning/r/Contact/0031/view'],
    [undefined, 'lead', '00Q1', undefined],
    ['https://x.my.salesforce.com', 'lead', undefined, undefined],
    ['https://x.my.salesforce.com', 'setup', '1', undefined],
  ])('%s %s %s', (instanceUrl, type, id, want) => {
    expect(salesforceRecordUrl(instanceUrl, type, id)).toBe(want);
  });
});

describe('describeSalesforceSyncResult', () => {
  const base = { created: 0, updated: 0, unchanged: 0, skipped: 0, failed: 0, remaining: 0, received: 0, imported: 0 };
  it.each([
    [{}, 'success', 'StoneSuite and Salesforce are already in step.'],
    [{ created: 2, updated: 1 }, 'success', 'Salesforce sync: 2 created, 1 updated.'],
    [{ received: 2, imported: 1 }, 'success', 'Salesforce sync: 2 received from Salesforce, 1 new lead imported.'],
    [{ failed: 1 }, 'warning', 'Salesforce sync: 1 failed.'],
    [{ created: 200, remaining: 5 }, 'warning', 'Salesforce sync: 200 created. 5 more records to send: run Sync now again.'],
  ])('%j', (r, kind, text) => {
    expect(describeSalesforceSyncResult({ ...base, ...r })).toEqual({ kind, text });
  });
});

describe('describeSalesforceLogEntry', () => {
  it.each([
    ['push', 'ok', 'Sent to Salesforce'],
    ['pull', 'ok', 'Received from Salesforce'],
    ['pull', 'skipped', 'Salesforce change not applied'],
    ['pull', 'error', 'Could not receive from Salesforce'],
  ] as const)('%s %s', (direction, status, want) => {
    const entry = { id: 1, objectType: 'lead', direction, status, createdAt: '2026-12-03T00:00:00Z' };
    expect(describeSalesforceLogEntry(entry)).toBe(want);
  });
});

describe('describeSalesforceRecord', () => {
  const now = new Date('2026-12-03T10:05:00Z');
  it.each([
    [{ state: 'synced', lastSyncedAt: '2026-12-03T10:00:00Z' }, 'Salesforce: synced 5m ago', 'ok'],
    [{ state: 'synced' }, 'Salesforce: synced', 'ok'],
    [{ state: 'failed' }, 'Salesforce: sync failed', 'bad'],
    [{ state: 'not_synced' }, 'Not in Salesforce', 'idle'],
  ] as const)('%j', (record, label, tone) => {
    expect(describeSalesforceRecord(record, now)).toEqual({ label, tone });
  });
});

describe('salesforceRecordLinks', () => {
  it.each([
    [{ leadId: '00Q1' }, ['lead']],
    [{ accountId: '0011', contactId: '0031' }, ['account', 'contact']],
    [{}, []],
  ])('%j', (record, types) => {
    expect(salesforceRecordLinks('https://x.my.salesforce.com', record).map((l) => l.objectType)).toEqual(types);
  });
});

describe('describeSalesforceRecordResult', () => {
  it.each([
    ['created', false, 'Added to Salesforce as a lead.'],
    ['updated', true, 'Updated in Salesforce. Newer details from Salesforce were added here first.'],
    ['unchanged', false, 'Salesforce already has the latest details.'],
    ['unchanged', true, 'Newer details from Salesforce were added here. There was nothing to send back.'],
  ] as const)('%s, received %s', (action, received, want) => {
    expect(describeSalesforceRecordResult({ action, received, sfId: '1', stage: 'Lead' })).toBe(want);
  });

  it('says what the org would not take', () => {
    expect(
      describeSalesforceRecordResult({ action: 'updated', received: false, sfId: '1', stage: 'Lead', leftOut: ['State'] }),
    ).toBe('Updated in Salesforce. Its state was left out: this Salesforce org does not list it.');
  });
});
