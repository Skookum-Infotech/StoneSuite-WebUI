import type { RampWebhookState, RampWebhookStatus } from '@/types/ramp';

export type RampWebhookTone = 'ok' | 'waiting' | 'off' | 'error';

export interface RampWebhookDescription {
  label: string;
  detail: string;
  tone: RampWebhookTone;
  /** Whether "Set up webhook" is worth offering. */
  canSetUp: boolean;
}

const DESCRIPTIONS: Record<RampWebhookState, RampWebhookDescription> = {
  active: {
    label: 'Live',
    detail: 'Ramp tells StoneSuite as soon as a bill is made, approved, rejected, paid or archived there.',
    tone: 'ok',
    canSetUp: true,
  },
  pending: {
    label: 'Waiting for Ramp',
    detail: 'Ramp has the webhook but has not confirmed it yet. If this stays, set it up again.',
    tone: 'waiting',
    canSetUp: true,
  },
  failed: {
    label: 'Not working',
    detail: 'Setting up the webhook failed. Changes in Ramp still come in through Sync now.',
    tone: 'error',
    canSetUp: true,
  },
  unavailable: {
    label: 'Not available here',
    detail:
      'This server has no public HTTPS address Ramp could post to, so Ramp changes come in when someone opens vendor bills or presses Sync now.',
    tone: 'off',
    canSetUp: false,
  },
  off: {
    label: 'Off',
    detail: 'Ramp changes come in when someone opens vendor bills or presses Sync now. Set up the webhook to get them at once.',
    tone: 'off',
    canSetUp: true,
  },
};

/** What the Ramp page says about the webhook. A status without one reads as off. */
export function describeRampWebhook(webhook: RampWebhookStatus | undefined): RampWebhookDescription {
  const base = DESCRIPTIONS[webhook?.state ?? 'off'] ?? DESCRIPTIONS.off;
  if (webhook?.state === 'failed' && webhook.message) {
    return { ...base, detail: `${webhook.message} Changes in Ramp still come in through Sync now.` };
  }
  return base;
}
