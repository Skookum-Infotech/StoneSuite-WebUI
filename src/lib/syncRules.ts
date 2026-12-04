import type { SyncRule, SyncRuleChoice, SyncRuleSource } from '@/types/integrationRules';

export const SYNC_RULES_KEY = ['integration-sync-rules'] as const;

/** The only shared record today: QuickBooks, HubSpot and Salesforce all have customers. */
export const CUSTOMER_ENTITY = 'customer';

const SOURCE_NAMES: Record<SyncRuleSource, string> = {
  quickbooks: 'QuickBooks',
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  none: 'Only StoneSuite',
};

/** One choice the admin can pick. */
export interface SyncRuleOption {
  value: SyncRuleChoice;
  label: string;
  hint: string;
  /** False for an integration that is not connected (unless it is the saved choice). */
  enabled: boolean;
}

/** The choices for the customer rule, given what is connected and what is saved. */
export function customerRuleOptions(connected: string[], choice: SyncRuleChoice): SyncRuleOption[] {
  const usable = (id: SyncRuleChoice) => connected.includes(id) || choice === id;
  return [
    {
      value: 'auto',
      label: 'Automatic',
      hint: 'QuickBooks when it is connected, otherwise HubSpot, then Salesforce.',
      enabled: true,
    },
    {
      value: 'quickbooks',
      label: 'QuickBooks',
      hint: connected.includes('quickbooks') ? 'Edits and new customers in QuickBooks come into StoneSuite.' : 'Not connected.',
      enabled: usable('quickbooks'),
    },
    {
      value: 'hubspot',
      label: 'HubSpot',
      hint: connected.includes('hubspot') ? 'Contact edits in HubSpot come into StoneSuite.' : 'Not connected.',
      enabled: usable('hubspot'),
    },
    {
      value: 'salesforce',
      label: 'Salesforce',
      hint: connected.includes('salesforce') ? 'Account and contact edits in Salesforce come into StoneSuite.' : 'Not connected.',
      enabled: usable('salesforce'),
    },
    {
      value: 'none',
      label: 'Only StoneSuite',
      hint: 'Customers are sent to every connected integration, and none can change them back.',
      enabled: true,
    },
  ];
}

/** The line under the choices saying what is actually in force right now. */
export function effectiveNote(rule: SyncRule): string {
  const now = SOURCE_NAMES[rule.effective];
  if (rule.choice === 'auto') {
    return rule.effective === 'none'
      ? 'No integration that can change customers is connected yet.'
      : `Right now that means ${now}.`;
  }
  if (rule.choice !== rule.effective) {
    const chosen = SOURCE_NAMES[rule.choice];
    return rule.effective === 'none'
      ? `${chosen} is not connected, so no integration changes customers for now.`
      : `${chosen} is not connected, so ${now} is used until it is.`;
  }
  return '';
}
