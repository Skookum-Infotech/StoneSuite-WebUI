// The Audit Log's CSV download: a spreadsheet with one line per changed field, so
// each value has its own cell and can be sorted and filtered.
import { toast } from 'sonner';
import { activityLabel, changeRows, fetchAuditExport } from '@/lib/auditExport';
import type { ReferenceNames } from '@/lib/auditNames';
import { actorLabel, formatAuditTime, resourceLabel } from '@/lib/auditLog';
import type { AuditEntry, AuditFilters } from '@/types/audit';

const HEADINGS = ['Date', 'Time', 'Record ID', 'Record Type', 'Activity', 'User', 'Field', 'Old Value', 'New Value'];
// A leading =, +, - or @ makes a spreadsheet run the cell as a formula; a plain
// negative number is safe and stays a number.
const FORMULA_START = /^[=+\-@\t\r]/;
const NEGATIVE_NUMBER = /^-\d+(\.\d+)?$/;

function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) && !NEGATIVE_NUMBER.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function auditCsv(entries: AuditEntry[], names: ReferenceNames = {}): string {
  const rows = entries.flatMap((e) => {
    const [date, time] = formatAuditTime(e.createdAt).split(', ');
    const record = [date, time ?? '', e.recordNumber, resourceLabel(e.resource), activityLabel(e.action), actorLabel(e)];
    return changeRows(e, names).map((r) => [...record, r.note ?? r.field, r.from, r.to]);
  });
  return [HEADINGS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Downloads the entries matching filters as a CSV file. */
export async function downloadAuditCsv(filters: AuditFilters): Promise<void> {
  const { entries, names } = await fetchAuditExport(filters);
  // The byte-order mark makes Excel read the file as UTF-8.
  const blob = new Blob(['﻿', auditCsv(entries, names)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  toast.success('Downloaded successfully!');
}
