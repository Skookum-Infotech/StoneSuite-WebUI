import type {
  RuleIntegration,
  SyncRule,
  SyncRuleChoice,
  SyncRuleEntity,
  SyncRuleSource,
} from '@/types/integrationRules';

export const SYNC_RULES_KEY = ['integration-sync-rules'] as const;

/** Customers: QuickBooks, HubSpot and Salesforce all have them. */
export const CUSTOMER_ENTITY: SyncRuleEntity = 'customer';
/** Leads and the prospects converted from them: HubSpot and Salesforce both have them. */
export const LEAD_ENTITY: SyncRuleEntity = 'lead';

const INTEGRATION_NAMES: Record<RuleIntegration, string> = {
  quickbooks: 'QuickBooks',
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
};

/** The display name of an integration a rule can name. */
export function integrationName(id: RuleIntegration): string {
  return INTEGRATION_NAMES[id];
}

/** How the page introduces one rule. */
export interface RuleCopy {
  title: string;
  /** Plural noun used in sentences, e.g. "customers". */
  noun: string;
  blurb: string;
  /** Hint under each choice. */
  hints: Record<SyncRuleChoice, string>;
  /** The integrations that have this record, when an older server does not say. */
  fallbackSources: RuleIntegration[];
}

export const RULE_COPY: Record<SyncRuleEntity, RuleCopy> = {
  customer: {
    title: 'Customers',
    noun: 'customers',
    blurb:
      'Customers are sent to every connected integration that has them. Pick the one whose edits may also come back into StoneSuite, so two systems never overwrite each other.',
    hints: {
      auto: 'QuickBooks when it is connected, otherwise HubSpot, then Salesforce.',
      quickbooks: 'Customer edits and new customers in QuickBooks come into StoneSuite.',
      hubspot: 'Contact edits in HubSpot come into StoneSuite.',
      salesforce: 'Account and contact edits in Salesforce come into StoneSuite.',
      none: 'Customers are only sent out. No integration can change them back.',
    },
    fallbackSources: ['quickbooks', 'hubspot', 'salesforce'],
  },
  lead: {
    title: 'Leads & prospects',
    noun: 'leads and prospects',
    blurb:
      'Leads and prospects are sent to HubSpot and Salesforce. With both connected, pick whose edits may come back, or let the latest edit win.',
    hints: {
      auto: 'Whichever connected CRM changed the record last wins.',
      quickbooks: 'QuickBooks has no leads.',
      hubspot: 'Only HubSpot edits come into StoneSuite. Salesforce edits are skipped.',
      salesforce: 'Only Salesforce edits come into StoneSuite. HubSpot edits are skipped.',
      none: 'Leads and prospects are only sent out. Neither CRM can change them back.',
    },
    fallbackSources: ['hubspot', 'salesforce'],
  },
};

/** The integrations that can change this rule's records. */
export function ruleSources(rule: SyncRule): RuleIntegration[] {
  return rule.sources?.length ? rule.sources : RULE_COPY[rule.entity].fallbackSources;
}

/** The connected integrations that can change this rule's records. */
export function connectedSources(rule: SyncRule, connected: string[]): RuleIntegration[] {
  return ruleSources(rule).filter((s) => connected.includes(s));
}

/** One choice the admin can pick. */
export interface SyncRuleOption {
  value: SyncRuleChoice;
  label: string;
  hint: string;
  /** False for an integration that is not connected (unless it is the saved choice). */
  enabled: boolean;
}

/** The choices for one rule, given what is connected and what is saved. */
export function ruleOptions(rule: SyncRule, connected: string[]): SyncRuleOption[] {
  const { hints } = RULE_COPY[rule.entity];
  const integrations = ruleSources(rule).map((id) => {
    const on = connected.includes(id);
    return {
      value: id,
      label: integrationName(id),
      hint: on ? hints[id] : 'Not connected.',
      enabled: on || rule.choice === id,
    };
  });
  return [
    { value: 'auto', label: 'Automatic', hint: hints.auto, enabled: true },
    ...integrations,
    { value: 'none', label: 'Only StoneSuite', hint: hints.none, enabled: true },
  ];
}

/** A short label for what is in force right now, shown as a badge. */
export function effectiveLabel(effective: SyncRuleSource): string {
  if (effective === 'none') return 'Only StoneSuite';
  if (effective === 'latest') return 'Latest edit wins';
  return integrationName(effective);
}

/** The line under the choices saying what is actually in force right now. */
export function effectiveNote(rule: SyncRule): string {
  const { noun } = RULE_COPY[rule.entity];
  const eff = rule.effective;
  if (rule.choice === 'auto') {
    if (eff === 'none') return `No integration that can change ${noun} is connected yet.`;
    if (eff === 'latest') return 'Right now that means HubSpot and Salesforce, whichever changed the record last.';
    return `Right now that means ${integrationName(eff)}.`;
  }
  if (rule.choice !== 'none' && rule.choice !== eff) {
    const chosen = integrationName(rule.choice);
    if (eff === 'none') return `${chosen} is not connected, so no integration changes ${noun} for now.`;
    return `${chosen} is not connected, so ${effectiveLabel(eff)} is used until it is.`;
  }
  return '';
}
