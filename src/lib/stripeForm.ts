import { z } from 'zod';
import type { StripeMode } from '@/types/stripe';

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]+$/;
const SIGNING_SECRET_PREFIX = 'whsec_';

/** The mode of a secret or restricted key, or null when the value is neither. */
export function stripeKeyMode(value: string): StripeMode | null {
  const match = SECRET_KEY.exec(value.trim());
  return match ? (match[2] as StripeMode) : null;
}

/** The key form. Once connected either field may be blank, but not both. */
export const stripeKeysSchema = (connected: boolean) =>
  z
    .object({ secretKey: z.string().trim(), webhookSecret: z.string().trim() })
    .superRefine(({ secretKey, webhookSecret }, ctx) => {
      const keyMissing = !secretKey && (!connected || !webhookSecret);
      if (keyMissing || (secretKey && !stripeKeyMode(secretKey))) {
        ctx.addIssue({
          code: 'custom',
          path: ['secretKey'],
          message: 'Enter a Stripe secret or restricted key (it starts with sk_ or rk_).',
        });
      }
      if (webhookSecret && !webhookSecret.startsWith(SIGNING_SECRET_PREFIX)) {
        ctx.addIssue({
          code: 'custom',
          path: ['webhookSecret'],
          message: `The signing secret starts with ${SIGNING_SECRET_PREFIX}.`,
        });
      }
    });
