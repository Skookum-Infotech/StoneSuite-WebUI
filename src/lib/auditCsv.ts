// The Audit Log's CSV download, laid out like the PDF: one line per changed
// field, with the save's own details written once, on its first line.
import { toast } from 'sonner';
import { AUDIT_EXPORT_MAX_ROWS, activityAndType, changeRows, fetchAuditExport, localDay } from '@/lib/auditExport';
import type { ReferenceNames } from '@/lib/auditNames';
import { actorLabel, formatAuditTime } from '@/lib/auditLog';
import type { AuditEntry, AuditFilters } from '@/types/audit';

const HEADINGS = ['Date', 'Record ID', 'Record Type', 'Activity', 'User', 'Field', 'Old Value', 'New Value'];
const NOT_SET = 'Not set';
// A leading =, +, - or @ makes a spreadsheet run the cell as a formula; a plain
// negative number is safe and stays a number.
const FORMULA_START = /^[=+\-@\t\r]/;
const NEGATIVE_NUMBER = /^-\d+(\.\d+)?$/;

function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) && !NEGATIVE_NUMBER.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function auditCsv(entries: AuditEntry[], names: ReferenceNames = {}): string {
  const shown = (value: string) => (value === '' || value === '—' ? NOT_SET : value);
  const rows = entries.flatMap((e) => {
    const { activity, recordType } = activityAndType(e);
    const save = [formatAuditTime(e.createdAt), e.recordNumber, recordType, activity, actorLabel(e)];
    return changeRows(e, names).map((change, i) => [
      ...(i === 0 ? save : save.map(() => '')),
      // A message about the whole save reads in the value column.
      ...(change.note
        ? ['Details', '', change.note]
        : [change.field, activity === 'Created' ? '' : shown(change.from), shown(change.to)]),
    ]);
  });
  return [HEADINGS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Downloads the entries matching filters as a CSV file. */
export async function downloadAuditCsv(filters: AuditFilters): Promise<void> {
  const { entries, names, truncated } = await fetchAuditExport(filters);
  // The byte-order mark makes Excel read the file as UTF-8.
  const blob = new Blob(['﻿', auditCsv(entries, names)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `audit-log-${localDay(new Date())}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  // The file has nowhere to say it was cut off, so the screen does.
  if (truncated) {
    toast.warning(`Downloaded the newest ${AUDIT_EXPORT_MAX_ROWS} entries only. Narrow the dates for the rest.`);
    return;
  }
  toast.success('Downloaded successfully!');
}
