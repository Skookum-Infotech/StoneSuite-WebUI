import { describe, expect, it } from 'vitest';
import {
  describeHubSpotRecord,
  describeLogEntry,
  describeSyncResult,
  hubspotRecordUrl,
  needsSchemaReconnect,
  parseHubSpotCallback,
} from './hubspotQuery';

describe('parseHubSpotCallback', () => {
  const cases: { name: string; search: string; ok: boolean; message?: RegExp }[] = [
    { name: 'full redirect', search: '?code=c&state=s', ok: true },
    { name: 'user denied', search: '?error=access_denied&state=s', ok: false, message: /cancelled or denied/ },
    { name: 'missing code', search: '?state=s', ok: false, message: /only reached from HubSpot/ },
    { name: 'missing state', search: '?code=c', ok: false, message: /only reached from HubSpot/ },
    { name: 'empty', search: '', ok: false, message: /only reached from HubSpot/ },
  ];

  it.each(cases)('$name', ({ search, ok, message }) => {
    const result = parseHubSpotCallback(search);
    expect(result.ok).toBe(ok);
    if (result.ok) {
      expect(result.params).toEqual({ code: 'c', state: 's' });
    } else {
      expect(result.message).toMatch(message as RegExp);
    }
  });
});

describe('hubspotRecordUrl', () => {
  it.each([
    { name: 'contact', hubId: 123, type: 'contact', id: '9', want: 'https://app.hubspot.com/contacts/123/record/0-1/9' },
    { name: 'company', hubId: 123, type: 'company', id: '9', want: 'https://app.hubspot.com/contacts/123/record/0-2/9' },
    { name: 'no hub', hubId: undefined, type: 'contact', id: '9', want: undefined },
    { name: 'no id', hubId: 123, type: 'contact', id: undefined, want: undefined },
    { name: 'setup row', hubId: 123, type: 'setup', id: '9', want: undefined },
  ])('$name', ({ hubId, type, id, want }) => {
    expect(hubspotRecordUrl(hubId, type, id)).toBe(want);
  });
});

describe('describeSyncResult', () => {
  const base = { created: 0, updated: 0, unchanged: 0, skipped: 0, failed: 0, remaining: 0, customFields: true };
  it.each([
    { name: 'nothing to do', r: base, kind: 'success', text: 'HubSpot is already up to date.' },
    { name: 'created and updated', r: { ...base, created: 2, updated: 1 }, kind: 'success', text: 'HubSpot sync: 2 created, 1 updated.' },
    { name: 'received', r: { ...base, updated: 1, received: 2 }, kind: 'success', text: 'HubSpot sync: 1 updated, 2 received from HubSpot.' },
    { name: 'failures warn', r: { ...base, updated: 1, failed: 1 }, kind: 'warning', text: 'HubSpot sync: 1 updated, 1 failed.' },
    { name: 'skipped', r: { ...base, skipped: 1 }, kind: 'success', text: 'HubSpot sync: 1 record has no email or name.' },
    {
      name: 'capped run',
      r: { ...base, created: 200, remaining: 5 },
      kind: 'warning',
      text: 'HubSpot sync: 200 created. 5 more records to send: run Sync now again.',
    },
    { name: 'no custom fields warns', r: { ...base, updated: 1, customFields: false }, kind: 'warning', text: 'HubSpot sync: 1 updated.' },
  ] as const)('$name', ({ r, kind, text }) => {
    expect(describeSyncResult(r)).toEqual({ kind, text });
  });
});

describe('describeLogEntry', () => {
  const entry = { id: 1, objectType: 'contact', direction: 'push', status: 'ok' as const, createdAt: '2026-12-02T00:00:00Z' };
  it.each([
    { name: 'sent', e: entry, want: 'Sent to HubSpot' },
    { name: 'error', e: { ...entry, status: 'error' as const }, want: 'Could not send to HubSpot' },
    { name: 'received', e: { ...entry, direction: 'pull' }, want: 'Received from HubSpot' },
    { name: 'pull error', e: { ...entry, direction: 'pull', status: 'error' as const }, want: 'Could not receive from HubSpot' },
    { name: 'pull skipped', e: { ...entry, direction: 'pull', status: 'skipped' as const }, want: 'HubSpot change not applied' },
    { name: 'setup', e: { ...entry, objectType: 'setup', status: 'skipped' as const }, want: 'StoneSuite fields in HubSpot' },
  ])('$name', ({ e, want }) => {
    expect(describeLogEntry(e)).toBe(want);
  });
});

describe('needsSchemaReconnect', () => {
  const connectedAt = '2026-12-02T10:00:00Z';
  const missing = { configured: true, connected: true, connectedAt, missingScopes: ['crm.schemas.contacts.write'] };
  const granted = { configured: true, connected: true, connectedAt };
  const row = (objectType: string, status: 'ok' | 'skipped', createdAt: string) => ({
    id: 1, objectType, direction: 'push', status, createdAt,
  });
  it.each([
    { name: 'no sync yet, scope missing', status: missing, log: [], want: true },
    { name: 'no sync yet, scope granted', status: granted, log: [], want: false },
    { name: 'pushed fine since reconnect', status: missing, log: [row('contact', 'ok', '2026-12-02T10:05:00Z')], want: false },
    {
      name: 'fields skipped since reconnect',
      status: granted,
      log: [row('contact', 'ok', '2026-12-02T10:05:01Z'), row('setup', 'skipped', '2026-12-02T10:05:00Z')],
      want: true,
    },
    {
      name: 'old skip from before reconnect is ignored',
      status: granted,
      log: [row('setup', 'skipped', '2026-12-01T09:00:00Z')],
      want: false,
    },
  ])('$name', ({ status, log, want }) => {
    expect(needsSchemaReconnect(status, log)).toBe(want);
  });
});

describe('describeHubSpotRecord', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  it.each([
    [{ state: 'synced' as const, lastSyncedAt: '2026-12-03T09:55:00Z' }, 'HubSpot: synced 5m ago', 'ok'],
    [{ state: 'synced' as const }, 'HubSpot: synced', 'ok'],
    [{ state: 'failed' as const, lastSyncedAt: '2026-12-03T09:55:00Z' }, 'HubSpot: sync failed', 'bad'],
    [{ state: 'not_synced' as const }, 'Not in HubSpot', 'idle'],
  ])('%o', (record, label, tone) => {
    expect(describeHubSpotRecord(record, now)).toEqual({ label, tone });
  });
});
