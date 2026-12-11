import { describe, expect, it } from 'vitest';
import { stateOf } from './useIntegrationStatuses';

const connected = { configured: true, connected: true };

describe('stateOf', () => {
  it.each([
    ['still loading', { error: null }, 'loading'],
    ['a failed status read', { error: new Error('x') }, 'error'],
    ['not set up on the server', { error: null, data: { configured: false, connected: false } }, 'not-set-up'],
    ['not connected', { error: null, data: { configured: true, connected: false } }, 'not-connected'],
    ['working', { error: null, data: connected }, 'connected'],
    ['disconnected on the provider side', { error: null, data: { ...connected, lostAt: '2026-12-11T10:00:00Z' } }, 'lost'],
    ['StoneSuite app refused', { error: null, data: { ...connected, appRefusedAt: '2026-12-11T10:00:00Z' } }, 'unavailable'],
    [
      'app refused wins over lost, since reconnecting would not help',
      { error: null, data: { ...connected, lostAt: '2026-12-11T09:00:00Z', appRefusedAt: '2026-12-11T10:00:00Z' } },
      'unavailable',
    ],
  ] as const)('%s', (_name, query, want) => {
    expect(stateOf(query)).toBe(want);
  });
});
