import type { HubSpotCallbackParams } from '@/types/hubspot';

/** React Query key for the tenant's HubSpot connection status. */
export const HUBSPOT_STATUS_KEY = ['hubspot-status'] as const;

/**
 * Reads HubSpot's redirect back to the app: the code and state to hand to the
 * backend, or an error message. HubSpot sends `error` when the user declines, and
 * a missing field means the URL was not a HubSpot redirect.
 */
export function parseHubSpotCallback(
  search: string,
): { ok: true; params: HubSpotCallbackParams } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'HubSpot authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  if (!code || !state) {
    return { ok: false, message: 'This page is only reached from HubSpot. Start the connection again.' };
  }
  return { ok: true, params: { code, state } };
}
