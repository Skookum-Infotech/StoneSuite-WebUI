import { describe, expect, it } from 'vitest';
import { describeLogEntry, parseQuickBooksCallback } from './quickbooksQuery';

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
