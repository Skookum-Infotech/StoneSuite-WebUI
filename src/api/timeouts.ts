import type { AxiosRequestConfig } from 'axios';

/** Requests that load data. */
export const LOAD_TIMEOUT_MS = 30_000;
/** Requests that save data, and slow loads. Longer than the server's own 120s
 *  limit: giving up first could show an error for a save that worked, and the
 *  user would save it again. */
export const SAVE_TIMEOUT_MS = 130_000;
/** Renewing the session. Every other request waits for it, and a retry must reach
 *  the server within 30s of the first try (its refresh-token grace window). */
export const REFRESH_TIMEOUT_MS = 20_000;

const SLOW_LOAD_PATHS = ['/tenant/reports/', '/tenant/replenishment'];
const LOAD_TIMEOUT_MESSAGE = 'The server is taking too long to respond. Please try again.';
const SAVE_TIMEOUT_MESSAGE =
  'The server took too long to respond. Check whether your change was saved before trying again.';

/** Gives a request the time limit for its kind, unless the caller set one. */
export function applyTimeout(config: AxiosRequestConfig): void {
  if (config.timeout) return;
  const path = (config.url ?? '').split('?')[0];
  const method = (config.method ?? 'get').toLowerCase();
  // Record lists are loaded with POST .../search.
  const isLoad = method === 'get' || method === 'head' || (method === 'post' && path.endsWith('/search'));
  const isSlowLoad = config.responseType === 'blob' || SLOW_LOAD_PATHS.some((slow) => path.startsWith(slow));

  if (path.endsWith('/auth/refresh')) config.timeout = REFRESH_TIMEOUT_MS;
  else config.timeout = isLoad && !isSlowLoad ? LOAD_TIMEOUT_MS : SAVE_TIMEOUT_MS;
  config.timeoutErrorMessage = isLoad ? LOAD_TIMEOUT_MESSAGE : SAVE_TIMEOUT_MESSAGE;
}
