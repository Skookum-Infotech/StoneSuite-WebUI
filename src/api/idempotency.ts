import type { AxiosRequestConfig } from 'axios';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/**
 * Request config that marks a create as safe to retry: the server returns the
 * record an earlier request with this key made instead of making another. It
 * answers 409 if a key comes back with a different body, so derive the key from
 * the exact payload being sent (see useIdempotencyKey).
 */
export function idempotencyConfig(key?: string): AxiosRequestConfig | undefined {
  return key ? { headers: { [IDEMPOTENCY_KEY_HEADER]: key } } : undefined;
}
