import { describe, expect, it } from 'vitest';
import type { SyncRule } from '@/types/integrationRules';
import { connectedSources, effectiveLabel, effectiveNote, ruleOptions } from './syncRules';

const customer = (choice: SyncRule['choice'], effective: SyncRule['effective'] = 'none'): SyncRule => ({
  entity: 'customer',
  choice,
  effective,
});
const lead = (choice: SyncRule['choice'], effective: SyncRule['effective'] = 'none'): SyncRule => ({
  entity: 'lead',
  choice,
  effective,
});

const enabledOf = (rule: SyncRule, connected: string[]) =>
  Object.fromEntries(ruleOptions(rule, connected).map((o) => [o.value, o.enabled]));

describe('ruleOptions', () => {
  it.each([
    [customer('auto'), ['quickbooks', 'hubspot'], { auto: true, quickbooks: true, hubspot: true, salesforce: false, none: true }],
    [customer('auto'), ['salesforce'], { auto: true, quickbooks: false, hubspot: false, salesforce: true, none: true }],
    // A saved choice stays selectable after its integration is disconnected.
    [customer('hubspot'), ['quickbooks'], { auto: true, quickbooks: true, hubspot: true, salesforce: false, none: true }],
    // Leads never offer QuickBooks: it has no leads.
    [lead('auto'), ['quickbooks', 'hubspot'], { auto: true, hubspot: true, salesforce: false, none: true }],
    [lead('auto'), ['hubspot', 'salesforce'], { auto: true, hubspot: true, salesforce: true, none: true }],
  ] as const)('%j with %j connected', (rule, connected, want) => {
    expect(enabledOf(rule, [...connected])).toEqual(want);
  });

  it('follows the order the server gives', () => {
    const rule: SyncRule = { ...lead('auto'), sources: ['salesforce', 'hubspot'] };
    expect(ruleOptions(rule, []).map((o) => o.value)).toEqual(['auto', 'salesforce', 'hubspot', 'none']);
  });
});

describe('connectedSources', () => {
  it('keeps only the connected integrations that have the record', () => {
    expect(connectedSources(lead('auto'), ['quickbooks', 'salesforce'])).toEqual(['salesforce']);
  });
});

describe('effectiveLabel', () => {
  it.each([
    ['quickbooks', 'QuickBooks'],
    ['none', 'Only StoneSuite'],
    ['latest', 'Latest edit wins'],
  ] as const)('%s -> %s', (eff, want) => {
    expect(effectiveLabel(eff)).toBe(want);
  });
});

describe('effectiveNote', () => {
  it.each([
    [customer('auto', 'quickbooks'), 'Right now that means QuickBooks.'],
    [customer('auto', 'salesforce'), 'Right now that means Salesforce.'],
    [customer('auto', 'none'), 'No integration that can change customers is connected yet.'],
    [customer('hubspot', 'hubspot'), ''],
    [customer('none', 'none'), ''],
    [customer('hubspot', 'quickbooks'), 'HubSpot is not connected, so QuickBooks is used until it is.'],
    [customer('quickbooks', 'none'), 'QuickBooks is not connected, so no integration changes customers for now.'],
    [lead('auto', 'latest'), 'Right now that means HubSpot and Salesforce, whichever changed the record last.'],
    [lead('auto', 'none'), 'No integration that can change leads and prospects is connected yet.'],
    [lead('salesforce', 'hubspot'), 'Salesforce is not connected, so HubSpot is used until it is.'],
  ])('%j -> %s', (r, want) => {
    expect(effectiveNote(r)).toBe(want);
  });
});
