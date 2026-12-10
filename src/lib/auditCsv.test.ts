import { describe, it, expect } from 'vitest';
import { auditCsv } from './auditCsv';
import type { AuditEntry } from '@/types/audit';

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
  it('gives each changed field its own line and cells', () => {
    const lines = auditCsv([
      { ...entry, details: { old: { memo: 'say "hi"', subtotal: 5 }, new: { memo: 'bye', subtotal: -5 } } },
    ]).split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('"Date","Time","Record ID","Record Type","Activity","User","Field","Old Value","New Value"');
    expect(lines[1]).toContain(`"'=1+1","Quote","Updated","a@example.com","Memo","say ""hi""","bye"`);
    expect(lines[2]).toContain('"Subtotal","5","-5"');
  });

  it('writes only the message for a delete', () => {
    const [, row] = auditCsv([{ ...entry, action: 'delete' }]).split('\r\n');
    expect(row).toContain('has been deleted. Its details are no longer available.","",""');
  });
});
