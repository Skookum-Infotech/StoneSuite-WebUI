import type { SyncRuleEntity } from '@/types/integrationRules';

/**
 * Which way one kind of record travels between StoneSuite and one integration:
 * `both` — sent out and changes come back; `out` — only sent; `in` — only received.
 */
export type SyncDirection = 'both' | 'out' | 'in';

/** The integrations the map has a column for, in the hub's order. */
export const COVERAGE_INTEGRATIONS = ['quickbooks', 'hubspot', 'salesforce', 'ramp', 'stripe', 'square'] as const;
export type CoverageIntegration = (typeof COVERAGE_INTEGRATIONS)[number];

/** One kind of record and how each integration syncs it. */
export interface CoverageRow {
  record: string;
  sync: Partial<Record<CoverageIntegration, SyncDirection>>;
  /** The sync rule that decides whose changes come back, when more than one integration can. */
  rule?: SyncRuleEntity;
}

/**
 * What each integration does with each kind of record, as the backend syncs them.
 * Only customers and leads come back from more than one integration, so they are the
 * only rows with a rule; every other record has a single source of changes.
 */
export const SYNC_COVERAGE: CoverageRow[] = [
  { record: 'Leads & prospects', sync: { hubspot: 'both', salesforce: 'both' }, rule: 'lead' },
  { record: 'Customers', sync: { quickbooks: 'both', hubspot: 'both', salesforce: 'both' }, rule: 'customer' },
  { record: 'Items', sync: { quickbooks: 'both' } },
  { record: 'Invoices', sync: { quickbooks: 'both' } },
  { record: 'Customer payments', sync: { quickbooks: 'both', stripe: 'in', square: 'in' } },
  { record: 'Credit memos', sync: { quickbooks: 'both' } },
  { record: 'Refunds', sync: { quickbooks: 'both' } },
  { record: 'Vendors', sync: { ramp: 'out' } },
  { record: 'Vendor bills', sync: { ramp: 'both' } },
  { record: 'Vendor payments', sync: { ramp: 'in' } },
];

export const DIRECTION_LABEL: Record<SyncDirection, string> = {
  both: 'Two-way',
  out: 'Sent from StoneSuite',
  in: 'Received into StoneSuite',
};
