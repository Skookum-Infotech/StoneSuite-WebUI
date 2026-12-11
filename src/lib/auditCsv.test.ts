// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { toast } from 'sonner';
import { auditCsv, downloadAuditCsv } from './auditCsv';
import { fetchAuditExport } from './auditExport';
import type * as AuditExport from './auditExport';
import { formatAuditTime } from './auditLog';
import { EMPTY_AUDIT_FILTERS, type AuditEntry } from '@/types/audit';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
vi.mock('./auditExport', async (original) => ({
  ...(await original<typeof AuditExport>()),
  fetchAuditExport: vi.fn(),
}));

const entry: AuditEntry = {
  id: 'e1',
  actorUserId: 'u1',
  actorEmail: 'a@example.com',
  recordNumber: '=1+1',
  action: 'update',
  resource: 'quote',
  resourceId: 'r1',
  details: { old: { memo: 'say "hi"' }, new: { memo: 'bye' } },
  createdAt: '2026-07-01T12:00:00Z',
};

describe('auditCsv', () => {
  it('gives each changed field a line, with the save written once', () => {
    const lines = auditCsv([
      { ...entry, details: { old: { memo: 'say "hi"', subtotal: 5 }, new: { memo: 'bye', subtotal: -5 } } },
    ]).split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      '"Date","Record ID","Record Type","Activity","User","Field","Old Value","New Value"',
    );
    expect(lines[1]).toContain(`"'=1+1","Quote","Updated","a@example.com","Memo","say ""hi""","bye"`);
    expect(lines[2]).toBe('"","","","","","Subtotal","5","-5"');
  });

  it('dates each save with its time', () => {
    const [, row] = auditCsv([entry]).split('\r\n');
    expect(row.startsWith(`"${formatAuditTime(entry.createdAt)}",`)).toBe(true);
  });

  it('calls an emailed document Sent, under its own record type', () => {
    const [, row] = auditCsv([
      { ...entry, action: 'document.sent', resource: 'document_send', details: { to: ['c@example.com'], workflowKey: 'sales_order' } },
    ]).split('\r\n');
    expect(row).toContain('"Sales Order","Sent"');
  });

  it('writes only the message for a delete', () => {
    const [, row] = auditCsv([{ ...entry, action: 'delete' }]).split('\r\n');
    expect(row).toContain('"Details","","Quote =1+1 has been deleted. Its details are no longer available."');
  });
});

describe('downloadAuditCsv', () => {
  it('names the file by the local date, not the UTC one', async () => {
    vi.mocked(fetchAuditExport).mockResolvedValue({ entries: [entry], names: {}, truncated: false });
    URL.createObjectURL = vi.fn(() => 'blob:audit');
    URL.revokeObjectURL = vi.fn();
    let name = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    vi.useFakeTimers({ now: new Date(2026, 11, 11, 0, 30) });

    await downloadAuditCsv(EMPTY_AUDIT_FILTERS);
    vi.useRealTimers();

    expect(name).toBe('audit-log-2026-12-11.csv');
  });

  it.each([
    { truncated: true, warnings: 1, successes: 0 },
    { truncated: false, warnings: 0, successes: 1 },
  ])('warns only when cut off (truncated: $truncated)', async ({ truncated, warnings, successes }) => {
    vi.clearAllMocks();
    vi.mocked(fetchAuditExport).mockResolvedValue({ entries: [entry], names: {}, truncated });
    URL.createObjectURL = vi.fn(() => 'blob:audit');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await downloadAuditCsv(EMPTY_AUDIT_FILTERS);

    expect(toast.warning).toHaveBeenCalledTimes(warnings);
    expect(toast.success).toHaveBeenCalledTimes(successes);
  });
});
