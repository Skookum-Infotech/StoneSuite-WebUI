import { describe, expect, it } from 'vitest';
import { parseHubSpotCallback } from './hubspotQuery';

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
