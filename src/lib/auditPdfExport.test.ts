import { describe, it, expect, vi } from 'vitest';
import { auditFilterSummary, auditPdfSections, buildAuditPdf } from './auditPdfExport';
import { EMPTY_AUDIT_FILTERS, type AuditEntry } from '@/types/audit';

vi.mock('@/services/companyProfileService', () => ({
  companyProfileService: { get: vi.fn().mockResolvedValue({ logoUrl: '' }) },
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

describe('auditPdfSections', () => {
  it('lists the record, user and changed fields in columns', () => {
    const [section] = auditPdfSections([entry]);
    expect(section.title).toContain('QT-1  ·  Quote');
    expect(section.meta).toContain('a@example.com');
    expect(section.rows).toEqual([['Memo', 'old note', 'new note']]);
  });

  it('says when a value was not set', () => {
    const [section] = auditPdfSections([{ ...entry, action: 'create', details: { new: { memo: 'first' } } }]);
    expect(section.rows).toEqual([['Memo', 'Not set', 'first']]);
  });

  it('keeps only the key fields of a new record', () => {
    const details = { new: { status: 'Draft', billingZip: '78701', adjustment: 0, grandTotal: 10 } };
    const [section] = auditPdfSections([{ ...entry, action: 'create', details }]);
    expect(section.rows.map((r) => r[0])).toEqual(['Status', 'Grand Total', 'Other fields']);
    expect(section.rows[2][2]).toBe('2 more, shown in the Audit Log');
  });

  it('writes a message instead of values on the delete entry only', () => {
    const [deleted, earlier] = auditPdfSections([
      { ...entry, action: 'delete', recordDeleted: true },
      { ...entry, recordDeleted: true },
    ]);
    expect(deleted.note).toBe('Quote QT-1 has been deleted. Its details are no longer available.');
    expect(deleted.rows).toEqual([]);
    expect(earlier.rows).toHaveLength(1);
  });

  it('says what was emailed and to whom', () => {
    const [section] = auditPdfSections([
      {
        ...entry,
        action: 'document.sent',
        resource: 'document_send',
        recordNumber: 'SORD-4',
        details: { to: ['c@example.com'], workflowKey: 'sales_order' },
      },
    ]);
    expect(section.note).toBe('Sales Order SORD-4 was emailed to c@example.com.');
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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    const doc = await buildAuditPdf(Array.from({ length: 60 }, () => entry), { summary: 'All entries' });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    vi.unstubAllGlobals();
  });
});
