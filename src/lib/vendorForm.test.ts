import { describe, it, expect } from 'vitest';
import {
  fromVendor, toCreatePayload, validateVendorForm, vendorCountryId, vendorDefaults, vendorLookupRows, vendorNameForDuplicateCheck,
} from './vendorForm';
import type { CrmLookups } from '@/services/lookupService';
import type { Vendor } from '@/types/vendor';

describe('vendorNameForDuplicateCheck', () => {
  it('uses the legal name for an Organization', () => {
    expect(vendorNameForDuplicateCheck({ vendor_type: 'Organization', legal_name: '  Acme Stone Supply, LLC ' }))
      .toBe('Acme Stone Supply, LLC');
  });

  it('joins first and last name for a Person', () => {
    expect(vendorNameForDuplicateCheck({ vendor_type: 'Person', given_name: 'Jane', family_name: 'Doe' }))
      .toBe('Jane Doe');
  });

  it('trims and drops a missing half of a Person name', () => {
    expect(vendorNameForDuplicateCheck({ vendor_type: 'Person', given_name: ' Jane ', family_name: '' }))
      .toBe('Jane');
  });

  it('defaults to Organization when vendor_type is unset', () => {
    expect(vendorNameForDuplicateCheck({ legal_name: 'Acme Corp' })).toBe('Acme Corp');
  });

  it('returns an empty string when no name field has been filled in', () => {
    expect(vendorNameForDuplicateCheck({ vendor_type: 'Person' })).toBe('');
    expect(vendorNameForDuplicateCheck({ vendor_type: 'Organization' })).toBe('');
  });
});

describe('validateVendorForm email (required)', () => {
  const emailBase = { ...vendorDefaults(), legal_name: 'Acme', state_id: '10' };
  const emailKeys = (d: Record<string, unknown>) => validateVendorForm(d).map((e) => e.key);
  it.each([
    ['missing', {}, ['email']],
    ['blank', { email: '  ' }, ['email']],
    ['malformed', { email: 'nope' }, ['email']],
    ['valid', { email: 'a@b.com' }, []],
    ['bad contact email', { email: 'a@b.com', contact_point_email: 'x' }, ['contact_point_email']],
    ['blank contact email ok', { email: 'a@b.com', contact_point_email: '' }, []],
  ])('%s', (_n, extra, expected) => {
    expect(emailKeys({ ...emailBase, ...extra })).toEqual(expected);
  });
});

describe('vendor state', () => {
  const lookups = {
    countries: [{ id: 1, code: 'US', name: 'United States' }, { id: 2, code: 'CA', name: 'Canada' }],
    states: [{ id: 10, code: 'TX', name: 'Texas', countryId: 1 }, { id: 20, code: 'ON', name: 'Ontario', countryId: 2 }],
  } as unknown as CrmLookups;

  it("offers only the asked country's states", () => {
    expect(vendorLookupRows({ lookupKey: 'states', countryId: '2' }, lookups)?.map((r) => r.name)).toEqual(['Ontario']);
    expect(vendorLookupRows({ lookupKey: 'countries' }, lookups)).toHaveLength(2);
    expect(vendorLookupRows({}, lookups)).toBeNull();
  });

  it.each([
    ['the US for a new vendor', {}, '1'],
    ["the saved state's country", { state_id: '20' }, '2'],
    ['the one picked, over the saved state', { country_id: '1', state_id: '20' }, '1'],
  ])('shows the states of %s', (_name, data, want) => {
    expect(vendorCountryId(data, lookups)).toBe(want);
  });

  it.each([
    ['10', 10],
    ['', null],
  ])('sends %j as stateId %s', (value, want) => {
    expect(toCreatePayload({ state_id: value }).stateId).toBe(want);
  });

  it('reads the state back into the form', () => {
    expect(fromVendor({ vendorType: 'Organization', stateId: 10 } as Vendor).state_id).toBe('10');
    expect(fromVendor({ vendorType: 'Organization' } as Vendor).state_id).toBe('');
  });
});

describe('validateVendorForm state (required)', () => {
  const filled = { ...vendorDefaults(), legal_name: 'Acme', given_name: 'Jane', family_name: 'Doe', email: 'a@b.com' };

  it.each([
    ['Organization without one', {}, ['state_id']],
    ['Person without one', { vendor_type: 'Person' }, ['state_id']],
    ['blank', { state_id: '' }, ['state_id']],
    ['chosen', { state_id: '10' }, []],
  ])('%s', (_name, extra, expected) => {
    expect(validateVendorForm({ ...filled, ...extra }).map((e) => e.key)).toEqual(expected);
  });
});
