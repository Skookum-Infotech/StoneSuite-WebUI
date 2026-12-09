import { z } from 'zod';

/** Square tokens are long runs of letters, digits, dashes and underscores. */
const TOKEN = /^[A-Za-z0-9_-]{20,}$/;
const MIN_KEY_LENGTH = 10;

/**
 * The connect form: a token, the environment, and a signature key for a webhook added
 * by hand (optional, or the only required field when just the key is being saved).
 */
export const squareConnectSchema = (opts: { tokenRequired: boolean; webhookKeyRequired: boolean }) =>
  z
    .object({
      accessToken: z.string().trim(),
      environment: z.enum(['sandbox', 'production']),
      webhookKey: z.string().trim(),
    })
    .superRefine(({ accessToken, webhookKey }, ctx) => {
      if (accessToken ? !TOKEN.test(accessToken) : opts.tokenRequired) {
        ctx.addIssue({ code: 'custom', path: ['accessToken'], message: 'Enter your Square access token.' });
      }
      if ((opts.webhookKeyRequired && !webhookKey) || (webhookKey && webhookKey.length < MIN_KEY_LENGTH)) {
        ctx.addIssue({ code: 'custom', path: ['webhookKey'], message: 'Enter the webhook signature key from Square.' });
      }
    });

export type SquareConnectForm = z.infer<ReturnType<typeof squareConnectSchema>>;
