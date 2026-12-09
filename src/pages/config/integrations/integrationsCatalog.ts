/** Where the integrations hub lives; each integration's own page sits beneath it. */
export const INTEGRATIONS_PATH = '/config/integrations';

/** The cross-integration sync rules and coverage map, linked from the hub's top right. */
export const SYNC_OPTIONS_PATH = `${INTEGRATIONS_PATH}/sync-options`;

/** The role-matrix resource every integration is gated by. */
export const INTEGRATION_RESOURCE = 'integration';

/** One tile on the Integrations hub. */
export interface IntegrationEntry {
  /** Stable key; also the key `useIntegrationStatuses` reports under. */
  id: string;
  name: string;
  /** One line shown under the name. */
  description: string;
  /** Groups tiles under a heading, e.g. "Accounting". */
  category: string;
  /** The integration's own page. */
  to: string;
  /** The integration's own logo, served from /public. Shown as-is: vendor brand rules (Intuit's) forbid boxing or recoloring it. */
  logo: string;
}

/**
 * Every integration the hub offers. Adding one is one entry here, a route in
 * router/index.tsx, and a status in hooks/useIntegrationStatuses.ts — the sidebar
 * and the hub itself need no change.
 */
export const INTEGRATIONS: IntegrationEntry[] = [
  {
    id: 'quickbooks',
    name: 'QuickBooks Online',
    description: 'Keep customers, items, invoices, payments, credit memos and refunds in step with your books.',
    category: 'Business apps',
    to: `${INTEGRATIONS_PATH}/quickbooks`,
    logo: '/integrations/quickbooks.svg',
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    description: 'Keep leads, prospects and customers in step with your HubSpot CRM.',
    category: 'Business apps',
    to: `${INTEGRATIONS_PATH}/hubspot`,
    logo: '/integrations/hubspot.svg',
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    description: 'Keep leads, prospects and customers in step with your Salesforce org.',
    category: 'Business apps',
    to: `${INTEGRATIONS_PATH}/salesforce`,
    logo: '/integrations/salesforce.svg',
  },
  {
    id: 'ramp',
    name: 'Ramp',
    description: 'Keep vendors, vendor bills and their payments in step with Ramp Accounts Payable.',
    category: 'Business apps',
    to: `${INTEGRATIONS_PATH}/ramp`,
    logo: '/integrations/ramp.svg',
  },
  {
    id: 'stripe',
    name: 'Stripe',
    description: 'Let customers pay invoices online into your own Stripe account, recorded automatically.',
    category: 'Payments',
    to: `${INTEGRATIONS_PATH}/stripe`,
    logo: '/integrations/stripe.svg',
  },
  {
    id: 'square',
    name: 'Square',
    description: 'Let customers pay invoices online into your own Square account, recorded automatically. Works alongside Stripe.',
    category: 'Payments',
    to: `${INTEGRATIONS_PATH}/square`,
    logo: '/integrations/square.svg',
  },
];

/** The entries grouped by category, in first-seen order. */
export function groupByCategory(entries: IntegrationEntry[]): { category: string; entries: IntegrationEntry[] }[] {
  const groups = new Map<string, IntegrationEntry[]>();
  for (const e of entries) groups.set(e.category, [...(groups.get(e.category) ?? []), e]);
  return [...groups.entries()].map(([category, list]) => ({ category, entries: list }));
}
