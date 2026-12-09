import { useQuery } from '@tanstack/react-query';
import { HUBSPOT_STATUS_KEY } from '@/lib/hubspotQuery';
import { QUICKBOOKS_STATUS_KEY } from '@/lib/quickbooksQuery';
import { RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { SALESFORCE_STATUS_KEY } from '@/lib/salesforceQuery';
import { SQUARE_STATUS_KEY } from '@/lib/squareQuery';
import { STRIPE_STATUS_KEY } from '@/lib/stripeQuery';
import { hubspotService } from '@/services/hubspotService';
import { quickbooksService } from '@/services/quickbooksService';
import { rampService } from '@/services/rampService';
import { salesforceService } from '@/services/salesforceService';
import { squareService } from '@/services/squareService';
import { stripeService } from '@/services/stripeService';

/** What a tile on the Integrations hub says about its integration. */
export type IntegrationState = 'loading' | 'connected' | 'not-connected' | 'not-set-up' | 'error';

/** The tile state for one integration's status query. */
function stateOf(q: { error: unknown; data?: { configured: boolean; connected: boolean } }): IntegrationState {
  if (q.error) return 'error';
  if (!q.data) return 'loading';
  if (!q.data.configured) return 'not-set-up';
  return q.data.connected ? 'connected' : 'not-connected';
}

/** Stripe and Square need nothing set up on the server; a refused key reads as an error. */
function keyedStateOf(q: { error: unknown; data?: { connected: boolean; state?: string } }): IntegrationState {
  if (q.data?.state === 'auth_error') return 'error';
  return stateOf({ error: q.error, data: q.data && { configured: true, connected: q.data.connected } });
}

/**
 * The connection state of every integration, keyed by catalog id. Each shares its
 * React Query key with its own page, so opening the tile reuses the same data.
 */
export function useIntegrationStatuses(): Record<string, IntegrationState> {
  const quickbooks = useQuery({ queryKey: QUICKBOOKS_STATUS_KEY, queryFn: quickbooksService.getStatus });
  const hubspot = useQuery({ queryKey: HUBSPOT_STATUS_KEY, queryFn: hubspotService.getStatus });
  const salesforce = useQuery({ queryKey: SALESFORCE_STATUS_KEY, queryFn: salesforceService.getStatus });
  const ramp = useQuery({ queryKey: RAMP_STATUS_KEY, queryFn: rampService.getStatus });
  const stripe = useQuery({ queryKey: STRIPE_STATUS_KEY, queryFn: stripeService.getStatus });
  const square = useQuery({ queryKey: SQUARE_STATUS_KEY, queryFn: squareService.getStatus });
  return {
    quickbooks: stateOf(quickbooks),
    hubspot: stateOf(hubspot),
    salesforce: stateOf(salesforce),
    ramp: stateOf(ramp),
    stripe: keyedStateOf(stripe),
    square: keyedStateOf(square),
  };
}
