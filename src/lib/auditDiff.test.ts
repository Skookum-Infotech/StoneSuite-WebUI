import { describe, it, expect } from 'vitest';
import { diffSnapshots, extractSnapshots, formatAuditValue, fieldLabel } from './auditDiff';

describe('diffSnapshots', () => {
  const cases: Array<[string, Record<string, unknown> | undefined, Record<string, unknown> | undefined, string[]]> = [
    ['only changed fields', { status: 'Open', total: 5 }, { status: 'Paid', total: 5 }, ['status']],
    ['ignores noisy keys', { id: 'a', updated_at: '1' }, { id: 'b', updated_at: '2' }, []],
    ['nested keys are flattened', { a: { b: 1 } }, { a: { b: 2 } }, ['a.b']],
    ['create has no diff', undefined, { name: 'X' }, []],
    ['delete has no diff', { name: 'X' }, undefined, []],
  ];
  it.each(cases)('%s', (_n, o, n, expected) => {
    expect(diffSnapshots(o, n).map((c) => c.field)).toEqual(expected);
  });

  it('formats from/to and label', () => {
    expect(diffSnapshots({ balanceDue: 10 }, { balanceDue: null })).toEqual([
      { field: 'balanceDue', label: 'Balance Due', from: '10', to: '—' },
    ]);
  });
});

describe('references and line items', () => {
  it('shows a reference by name, and #id when unknown', () => {
    const names = { states: { '5': 'Texas', '6': 'Ohio' } };
    const rows = diffSnapshots(
      { billing: { stateId: 6 }, paymentTermsId: null },
      { billing: { stateId: 5 }, paymentTermsId: 1 },
      names,
    );
    expect(rows.map((c) => [c.label, c.from, c.to])).toEqual([
      ['Billing State', 'Ohio', 'Texas'],
      ['Payment Terms', '—', '#1'],
    ]);
  });

  it('lists only the main fields of an added line', () => {
    const line = { sku: 'A-1', itemName: 'Slab', quantity: 2, taxPercent: 0 };
    const rows = diffSnapshots({ items: [] }, { items: [line] }).filter((c) => c.field !== 'items');
    expect(rows.map((c) => c.field)).toEqual(['items.1.itemName', 'items.1.quantity']);
  });

  it('keeps every field of a changed line', () => {
    const rows = diffSnapshots({ items: [{ sku: 'A-1' }] }, { items: [{ sku: 'B-2' }] });
    expect(rows.map((c) => c.label)).toEqual(['Items 1 SKU']);
  });
});

describe('extractSnapshots', () => {
  it('reads old/new and tolerates junk', () => {
    expect(extractSnapshots({ old: { a: 1 }, new: { a: 2 } })).toEqual({ old: { a: 1 }, new: { a: 2 } });
    expect(extractSnapshots(null)).toEqual({});
    expect(extractSnapshots({ new: 'x' })).toEqual({ old: undefined, new: undefined });
  });
});

describe('formatAuditValue / fieldLabel', () => {
  it('formats primitives', () => {
    expect(formatAuditValue(true)).toBe('Yes');
    expect(formatAuditValue('')).toBe('—');
    expect(formatAuditValue([1, 2, 3, 4])).toBe('1, 2, 3 (+1 more)');
  });
  it('humanizes camelCase and snake_case', () => {
    expect(fieldLabel('salesTaxPercent')).toBe('Sales Tax Percent');
    expect(fieldLabel('vendor_id')).toBe('Vendor Id');
  });
});

describe('diffSnapshots on saved documents', () => {
  it('compares line items field by field, past any preview length', () => {
    const items = (last: number) => ({ items: [1, 2, 3, last].map((quantity) => ({ quantity })) });
    expect(diffSnapshots(items(4), items(9))).toEqual([
      { field: 'items.4.quantity', label: 'Items 4 Quantity', from: '4', to: '9' },
    ]);
  });

  it('hides internal ids and shows a status once', () => {
    const changes = diffSnapshots(
      { status: 'Draft', statusCode: 'DRFT', vendorId: 1, currentStateId: 'a' },
      { status: 'Sent', statusCode: 'SENT', vendorId: 2, currentStateId: 'b' },
    );
    expect(changes.map((c) => c.field)).toEqual(['status']);
  });

  it('lists every field of a new record against an empty one', () => {
    expect(diffSnapshots({}, { coreFields: { name: 'Acme' } })).toEqual([
      { field: 'coreFields.name', label: 'Name', from: '—', to: 'Acme' },
    ]);
  });
});

describe('diffSnapshots status codes', () => {
  it.each([
    ['crm_status_code', 'crm_status_name'],
    ['orderStatusCode', 'orderStatusName'],
  ])('drops %s when %s is present', (code, name) => {
    const changes = diffSnapshots({ [code]: 'A', [name]: 'Active' }, { [code]: 'H', [name]: 'Hold' });
    expect(changes.map((c) => c.field)).toEqual([name]);
  });
});
