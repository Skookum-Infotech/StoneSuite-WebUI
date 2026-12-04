import { describe, expect, it } from 'vitest';
import type { SyncRule } from '@/types/integrationRules';
import { customerRuleOptions, effectiveNote } from './syncRules';

const enabledOf = (connected: string[], choice: SyncRule['choice']) =>
  Object.fromEntries(customerRuleOptions(connected, choice).map((o) => [o.value, o.enabled]));

describe('customerRuleOptions', () => {
  it.each([
    [['quickbooks', 'hubspot'], 'auto', { auto: true, quickbooks: true, hubspot: true, salesforce: false, none: true }],
    [['hubspot'], 'auto', { auto: true, quickbooks: false, hubspot: true, salesforce: false, none: true }],
    [['quickbooks'], 'auto', { auto: true, quickbooks: true, hubspot: false, salesforce: false, none: true }],
    [['salesforce'], 'auto', { auto: true, quickbooks: false, hubspot: false, salesforce: true, none: true }],
    // A saved choice stays selectable after its integration is disconnected.
    [['quickbooks'], 'hubspot', { auto: true, quickbooks: true, hubspot: true, salesforce: false, none: true }],
  ] as const)('connected %j, saved %s', (connected, choice, want) => {
    expect(enabledOf([...connected], choice)).toEqual(want);
  });
});

describe('effectiveNote', () => {
  const rule = (choice: SyncRule['choice'], effective: SyncRule['effective']): SyncRule => ({
    entity: 'customer',
    choice,
    effective,
  });

  it.each([
    [rule('auto', 'quickbooks'), 'Right now that means QuickBooks.'],
    [rule('auto', 'hubspot'), 'Right now that means HubSpot.'],
    [rule('auto', 'salesforce'), 'Right now that means Salesforce.'],
    [rule('auto', 'none'), 'No integration that can change customers is connected yet.'],
    [rule('hubspot', 'hubspot'), ''],
    [rule('none', 'none'), ''],
    [rule('hubspot', 'quickbooks'), 'HubSpot is not connected, so QuickBooks is used until it is.'],
    [rule('quickbooks', 'none'), 'QuickBooks is not connected, so no integration changes customers for now.'],
  ])('%j -> %s', (r, want) => {
    expect(effectiveNote(r)).toBe(want);
  });
});
