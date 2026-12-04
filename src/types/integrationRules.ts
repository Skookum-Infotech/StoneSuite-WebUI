/** Which integration may change a kind of StoneSuite record. `auto` follows what is connected. */
export type SyncRuleChoice = 'auto' | 'quickbooks' | 'hubspot' | 'salesforce' | 'none';

/** What a rule resolves to right now (never `auto`). */
export type SyncRuleSource = Exclude<SyncRuleChoice, 'auto'>;

/** One entity's rule, as GET /tenant/integrations/sync-rules returns it. */
export interface SyncRule {
  /** Today only 'customer'. */
  entity: string;
  choice: SyncRuleChoice;
  effective: SyncRuleSource;
  updatedAt?: string;
  updatedBy?: string;
}

/** Every rule plus which integrations are connected. */
export interface SyncRules {
  rules: SyncRule[];
  /** Connected integration ids: 'quickbooks', 'hubspot', 'salesforce'. */
  connected: string[];
}
