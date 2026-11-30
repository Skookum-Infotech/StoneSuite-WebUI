import { describe, it, expect } from 'vitest';
import { filteredListViews, listViews, sameListView, type ListViewState } from './listViews';

const SORT_FIELDS = ['createdAt', 'balanceDue', 'grandTotal'] as const;
const plain = listViews('invoices', SORT_FIELDS);
const base: ListViewState = { term: 'INV-1', sortBy: 'balanceDue', sortDir: 'desc' };

describe('listViews', () => {
  it.each(SORT_FIELDS)('accepts sorting by %s in either direction', (sortBy) => {
    expect(plain.isState({ term: '', sortBy, sortDir: 'asc' })).toBe(true);
    expect(plain.isState({ term: 'x', sortBy, sortDir: 'desc' })).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'balanceDue'],
    ['an array', []],
    ['an empty object', {}],
    ['a numeric term', { ...base, term: 5 }],
    ['a missing term', { sortBy: 'createdAt', sortDir: 'asc' }],
    ['a sort field the list does not have', { ...base, sortBy: 'customerName' }],
    ['a non-string sort field', { ...base, sortBy: 3 }],
    ['an unknown direction', { ...base, sortDir: 'up' }],
    ['a missing direction', { term: '', sortBy: 'createdAt' }],
  ])('rejects %s', (_name, value) => {
    expect(plain.isState(value)).toBe(false);
  });

  it('ignores extra keys rather than failing on them', () => {
    expect(plain.isState({ ...base, columns: ['a'] })).toBe(true);
  });
});

describe('filteredListViews', () => {
  const empty = {
    owner: '',
    category: '' as number | '',
    inactive: false,
    customFields: {} as Record<string, string>,
  };
  const config = filteredListViews('accounts', SORT_FIELDS, empty, ['category']);
  const filters = { owner: 'u-1', category: 4, inactive: true, customFields: { cf_a: 'x' } };

  it.each([
    ['cleared filters', empty],
    ['chosen filters', filters],
  ])('accepts %s', (_name, value) => {
    expect(config.isState({ ...base, filters: value })).toBe(true);
  });

  it.each([
    ['no filters at all', undefined],
    ['filters that are not an object', 'u-1'],
    ['a missing filter', { owner: '', category: '', inactive: false }],
    ['a number for a text filter', { ...filters, owner: 7 }],
    ['a string for a switch', { ...filters, inactive: 'true' }],
    ['a non-string custom field', { ...filters, customFields: { cf_a: 1 } }],
    ['custom fields that are not an object', { ...filters, customFields: [] }],
  ])('rejects %s', (_name, value) => {
    expect(config.isState({ ...base, filters: value })).toBe(false);
  });

  it('still checks the search and sort', () => {
    expect(config.isState({ ...base, sortBy: 'nope', filters })).toBe(false);
  });
});

describe('sameListView', () => {
  it.each([
    ['identical views', base, true],
    ['a search that differs only by padding', { ...base, term: '  INV-1 ' }, true],
    ['a different search', { ...base, term: 'INV-2' }, false],
    ['a different sort field', { ...base, sortBy: 'grandTotal' }, false],
    ['a different direction', { ...base, sortDir: 'asc' as const }, false],
  ])('%s', (_name, other, want) => {
    expect(sameListView(base, other)).toBe(want);
  });

  const left = { ...base, filters: { a: '1', b: '2', c: { x: '1', y: '2' } } };

  it.each([
    ['the same filters in another key order', { b: '2', a: '1', c: { y: '2', x: '1' } }, true],
    ['a changed filter', { a: '1', b: '3', c: { x: '1', y: '2' } }, false],
    ['a changed nested filter', { a: '1', b: '2', c: { x: '1', y: '3' } }, false],
  ])('compares %s', (_name, filters, want) => {
    expect(sameListView(left, { ...base, filters })).toBe(want);
  });
});
