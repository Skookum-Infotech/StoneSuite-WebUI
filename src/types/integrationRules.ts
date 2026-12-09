/** An integration that can change shared StoneSuite records. */
export type RuleIntegration = 'quickbooks' | 'hubspot' | 'salesforce';

/** Which integration may change a kind of StoneSuite record. `auto` follows what is connected. */
export type SyncRuleChoice = 'auto' | RuleIntegration | 'none';

/**
 * What a rule resolves to right now (never `auto`). `latest` only happens for leads:
 * on Automatic with both CRMs connected, whichever changed the record last wins.
 */
export type SyncRuleSource = RuleIntegration | 'none' | 'latest';

/** The kinds of record a rule can be set for: customers, and leads with their prospects. */
export type SyncRuleEntity = 'customer' | 'lead';

/** One entity's rule, as GET /tenant/integrations/sync-rules returns it. */
export interface SyncRule {
  entity: SyncRuleEntity;
  choice: SyncRuleChoice;
  effective: SyncRuleSource;
  /** The integrations that can change this entity, in Automatic's order of preference. */
  sources?: RuleIntegration[];
  updatedAt?: string;
  updatedBy?: string;
}

/** Every rule plus which integrations are connected. */
export interface SyncRules {
  rules: SyncRule[];
  /** Connected (and working) integration ids: 'quickbooks', 'hubspot', 'salesforce'. */
  connected: string[];
}
