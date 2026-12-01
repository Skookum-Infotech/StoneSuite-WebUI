import { useQuery } from '@tanstack/react-query';
import { quickbooksService } from '@/services/quickbooksService';
import type { QuickBooksMatchedAccounts } from '@/types/quickbooks';

const QUICKBOOKS_ACCOUNTS_KEY = ['quickbooks-matched-accounts'] as const;

/** Fresh enough to open the form twice; a new account added in QuickBooks shows up after this. */
const STALE_MS = 60_000;

/** The matched accounts as a set, or null while QuickBooks is not connected. */
function toSet(result: QuickBooksMatchedAccounts): ReadonlySet<string> | null {
  return result.connected ? new Set(result.accountIds) : null;
}

/**
 * The StoneSuite accounts that QuickBooks has a counterpart for (matched by account number,
 * then name), so a form can keep people from picking one an item could not be sent with.
 *
 * The data is undefined while loading or when the lookup failed, and null when QuickBooks
 * is not connected. In all three cases the form offers every account: the check is a
 * guard rail, not a reason to stop someone saving an item.
 */
export function useQuickBooksMatchedAccounts() {
  return useQuery({
    queryKey: QUICKBOOKS_ACCOUNTS_KEY,
    queryFn: () => quickbooksService.matchedAccounts(),
    staleTime: STALE_MS,
    retry: false,
    select: toSet,
  });
}
