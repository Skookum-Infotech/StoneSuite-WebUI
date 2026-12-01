import { useQuery } from '@tanstack/react-query';
import { QUICKBOOKS_STATUS_KEY } from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';

/** What a tile on the Integrations hub says about its integration. */
export type IntegrationState = 'loading' | 'connected' | 'not-connected' | 'not-set-up' | 'error';

/**
 * The connection state of every integration, keyed by catalog id. QuickBooks shares
 * its React Query key with its own page, so opening the tile reuses the same data.
 */
export function useIntegrationStatuses(): Record<string, IntegrationState> {
  const quickbooks = useQuery({ queryKey: QUICKBOOKS_STATUS_KEY, queryFn: quickbooksService.getStatus });

  let qb: IntegrationState = 'loading';
  if (quickbooks.error) qb = 'error';
  else if (quickbooks.data) {
    if (!quickbooks.data.configured) qb = 'not-set-up';
    else qb = quickbooks.data.connected ? 'connected' : 'not-connected';
  }
  return { quickbooks: qb };
}
