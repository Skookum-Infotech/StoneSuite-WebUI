/** React Query key for the tenant's QuickBooks connection status. */
export const QUICKBOOKS_STATUS_KEY = ['quickbooks-status'] as const;

export interface QuickBooksCallbackQuery {
  code: string;
  state: string;
  realmId: string;
}

/**
 * Reads what Intuit appended to the redirect URL. Returns the params to post
 * to the backend, or an error message: Intuit sends `error` when the user
 * declines, and a missing field means the URL was not an Intuit redirect.
 */
export function parseQuickBooksCallback(
  search: string,
): { ok: true; params: QuickBooksCallbackQuery } | { ok: false; message: string } {
  const q = new URLSearchParams(search);
  if (q.get('error')) {
    return { ok: false, message: 'QuickBooks authorization was cancelled or denied.' };
  }
  const code = q.get('code');
  const state = q.get('state');
  const realmId = q.get('realmId');
  if (!code || !state || !realmId) {
    return { ok: false, message: 'This page is only reached from QuickBooks. Start the connection again.' };
  }
  return { ok: true, params: { code, state, realmId } };
}
