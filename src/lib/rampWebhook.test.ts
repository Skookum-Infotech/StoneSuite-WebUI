import { describe, expect, it } from 'vitest';
import type { RampWebhookStatus } from '@/types/ramp';
import { describeRampWebhook } from './rampWebhook';

describe('describeRampWebhook', () => {
  it.each<[RampWebhookStatus | undefined, string, string, boolean]>([
    [undefined, 'Off', 'off', true],
    [{ state: 'off' }, 'Off', 'off', true],
    [{ state: 'active' }, 'Live', 'ok', true],
    [{ state: 'pending' }, 'Waiting for Ramp', 'waiting', true],
    [{ state: 'failed' }, 'Not working', 'error', true],
    [{ state: 'unavailable' }, 'Not available here', 'off', false],
  ])('%j reads as %s', (webhook, label, tone, canSetUp) => {
    const d = describeRampWebhook(webhook);
    expect(d.label).toBe(label);
    expect(d.tone).toBe(tone);
    expect(d.canSetUp).toBe(canSetUp);
  });

  it("shows the server's reason for a failure", () => {
    const d = describeRampWebhook({ state: 'failed', message: 'Ramp refused the webhook: Ramp answered 403.' });
    expect(d.detail).toContain('Ramp answered 403');
    expect(d.detail).toContain('Sync now');
  });
});
