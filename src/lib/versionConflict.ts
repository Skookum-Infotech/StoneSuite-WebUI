import { AxiosError } from 'axios';
import { apiErrorMessage } from '@/api/tenantClient';

export const VERSION_CONFLICT_MESSAGE = 'This was changed by someone else.';

const HTTP_CONFLICT = 409;
// A 409 also covers refused transitions and idempotency clashes, so the status
// alone does not identify a stale save.
const VERSION_CONFLICT_PATTERN = /changed by someone else/i;

export function isVersionConflict(err: unknown): boolean {
  if (!(err instanceof AxiosError) || err.response?.status !== HTTP_CONFLICT) return false;
  const message = (err.response.data as { message?: string } | undefined)?.message;
  return VERSION_CONFLICT_PATTERN.test(message ?? '');
}

/** `apiErrorMessage`, with a stale save worded without the server's "reload"
 *  advice: the user's unsaved form is still on screen. */
export function saveErrorMessage(err: unknown, fallback: string): string {
  return isVersionConflict(err) ? VERSION_CONFLICT_MESSAGE : apiErrorMessage(err, fallback);
}
