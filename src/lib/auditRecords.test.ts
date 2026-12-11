import { describe, it, expect } from 'vitest';
import { auditRecordPath } from './auditRecords';

describe('auditRecordPath', () => {
  it.each([
    ['customer', 'abc', '/crm/customer/abc?tab=audit'],
    ['accounting_period', 'abc', null],
    ['quote', '', null],
  ])('auditRecordPath(%p, %p) -> %p', (resource, id, expected) => {
    expect(auditRecordPath(resource, id)).toBe(expected);
  });
});
