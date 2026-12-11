import { describe, it, expect, vi } from 'vitest';
import { buildAuditPdf } from './auditPdfExport';
import { auditFilterSummary, auditPdfEntries } from './auditPdfReport';
import { EMPTY_AUDIT_FILTERS, type AuditEntry } from '@/types/audit';

vi.mock('@/services/companyProfileService', () => ({
  companyProfileService: { get: vi.fn().mockResolvedValue({ companyName: 'Acme Stone' }) },
}));

const entry: AuditEntry = {
  id: 'e1',
  actorUserId: 'u1',
  actorEmail: 'a@example.com',
  recordNumber: 'QT-1',
  action: 'update',
  resource: 'quote',
  resourceId: 'r1',
  details: { old: { memo: 'old note' }, new: { memo: 'new note' } },
  createdAt: '2026-07-01T12:00:00Z',
};

describe('auditPdfEntries', () => {
  it('names the user, action, module, record and changes', () => {
    const [row] = auditPdfEntries([entry]);
    expect(row).toMatchObject({ user: 'a@example.com', action: 'Updated', module: 'Quote', recordNumber: 'QT-1' });
    expect(row.when).toContain('2026');
    expect(row.changes).toEqual([['Memo', 'old note', 'new note']]);
  });

  it('names the record when the saved data does', () => {
    const [row] = auditPdfEntries([{ ...entry, details: { new: { displayName: 'AT Fix' } } }]);
    expect(row.recordName).toBe('AT Fix');
  });

  it('puts a dash for the old value of a new record', () => {
    const [row] = auditPdfEntries([{ ...entry, action: 'create', details: { new: { memo: 'first' } } }]);
    expect(row.changes).toEqual([['Memo', '—', 'first']]);
  });

  it('keeps only the key fields and line items of a new record', () => {
    const details = { new: { status: 'Draft', billingZip: '78701', grandTotal: 10, items: [{ quantity: 2 }] } };
    const [row] = auditPdfEntries([{ ...entry, action: 'create', details }]);
    expect(row.changes.map((c) => c[0])).toEqual(['Status', 'Grand Total', 'Items 1 Quantity', 'Other fields']);
  });

  it('shows no details on the delete entry only', () => {
    const [deleted, earlier] = auditPdfEntries([
      { ...entry, action: 'delete', recordDeleted: true, details: { old: { displayName: 'Gone' } } },
      { ...entry, recordDeleted: true },
    ]);
    expect(deleted.note).toBe('Quote QT-1 has been deleted. Its details are no longer available.');
    expect(deleted.changes).toEqual([]);
    expect(deleted.recordName).toBe('');
    expect(earlier.changes).toHaveLength(1);
  });

  it('reports an emailed document as sent, under its own module', () => {
    const [row] = auditPdfEntries([
      {
        ...entry,
        action: 'document.sent',
        resource: 'document_send',
        recordNumber: 'SORD-4',
        details: { to: ['c@example.com'], workflowKey: 'sales_order', recordId: 'so1' },
      },
    ]);
    expect(row).toMatchObject({ action: 'Sent', module: 'Sales Order' });
    expect(row.note).toBe('Sales Order SORD-4 was emailed to c@example.com.');
  });
});

describe('auditFilterSummary', () => {
  it('names the filters in force', () => {
    expect(auditFilterSummary(EMPTY_AUDIT_FILTERS, '')).toBe('All entries');
    expect(auditFilterSummary({ ...EMPTY_AUDIT_FILTERS, resource: 'quote', actor: 'u1' }, 'a@example.com')).toBe(
      'Record Type: Quote   |   User: a@example.com',
    );
  });
});

describe('buildAuditPdf', () => {
  it('flows many entries over several pages', async () => {
    const doc = await buildAuditPdf(Array.from({ length: 60 }, () => entry));
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });

  it('builds a report when nothing matches', async () => {
    const doc = await buildAuditPdf([]);
    expect(doc.getNumberOfPages()).toBe(1);
  });
});
