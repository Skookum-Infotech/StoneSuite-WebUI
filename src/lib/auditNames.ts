// Names for the numeric references an audit snapshot stores (state, terms, owner
// and so on), taken from the CRM lookups.
import type { CrmLookups } from '@/services/lookupService';

export type ReferenceKind =
  | 'states'
  | 'countries'
  | 'currencies'
  | 'paymentTerms'
  | 'priceLevels'
  | 'employees';

export type ReferenceNames = Partial<Record<ReferenceKind, Record<string, string>>>;

// Matched against the last part of a field's path.
const KEY_KINDS: [RegExp, ReferenceKind][] = [
  [/^stateId$|addr_state$/, 'states'],
  [/^(countryId|nationalityCountryId)$|addr_country$/, 'countries'],
  [/^currencyId$|_currency$/, 'currencies'],
  [/^paymentTermsId$|payment_terms$/, 'paymentTerms'],
  [/^priceLevelId$|price_level$/, 'priceLevels'],
  [/^(ownerEmployeeId|salesRepEmployeeId)$|_sales_rep$/, 'employees'],
];

/** The lookup list a field's value points into, if it is one we can name. */
export function referenceKind(key: string): ReferenceKind | undefined {
  return KEY_KINDS.find(([pattern]) => pattern.test(key))?.[1];
}

export function referenceNames(lookups: CrmLookups | undefined): ReferenceNames {
  if (!lookups) return {};
  const names: ReferenceNames = {};
  for (const [, kind] of KEY_KINDS) {
    names[kind] = Object.fromEntries((lookups[kind] ?? []).map((i) => [String(i.id), i.name]));
  }
  return names;
}
