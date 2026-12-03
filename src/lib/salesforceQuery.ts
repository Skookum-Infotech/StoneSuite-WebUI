import type { SalesforceCallbackParams } from '@/types/salesforce';

/** React Query key for the tenant's Salesforce connection status. */
export const SALESFORCE_STATUS_KEY = ['salesforce-status'] as const;

/**
 * Reads Salesforce's redirect back to the app: the code and state to hand to
 * the backend, or an error message. Salesforce sends `error` when the user
 * declines, and a missing field means the URL was not a Salesforce redirect.
 */
export function parseSalesforceCallback(
  search: string,
): { ok: true; params: SalesforceCallbackParams } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'Salesforce authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  if (!code || !state) {
    return { ok: false, message: 'This page is only reached from Salesforce. Start the connection again.' };
  }
  return { ok: true, params: { code, state } };
}
