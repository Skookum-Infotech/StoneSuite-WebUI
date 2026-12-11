// What the Audit Log's PDF and CSV downloads share: which entries they hold and
// how one save's changes read.
import { auditService } from '@/services/auditService';
import { lookupService } from '@/services/lookupService';
import { referenceNames, type ReferenceNames } from '@/lib/auditNames';
import { diffSnapshots, extractSnapshots } from '@/lib/auditDiff';
import { AUDIT_ACTIVITIES, activityOf, buildAuditParams, documentSentMessage, recordDeletedMessage, resourceLabel, sentDocument } from '@/lib/auditLog';
import type { AuditEntry, AuditFilters } from '@/types/audit';

/** The most entries one download holds. */
export const AUDIT_EXPORT_MAX_ROWS = 1000;
const EXPORT_PAGE_SIZE = 100;

export interface AuditExportData {
  entries: AuditEntry[];
  names: ReferenceNames;
  /** True when more entries matched than the download holds. */
  truncated: boolean;
}

export function activityLabel(action: string): string {
  return AUDIT_ACTIVITIES.find((a) => a.value === activityOf(action))?.label ?? '';
}

const SENT = 'Sent';

/** yyyy-mm-dd in the viewer's time zone. */
export function localDay(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

/** What a download calls one save. An emailed document is reported under the
 *  document it was, as "Sent". */
export function activityAndType(entry: AuditEntry): { activity: string; recordType: string } {
  const sent = sentDocument(entry);
  return {
    activity: sent ? SENT : activityLabel(entry.action),
    recordType: resourceLabel(sent?.resource || entry.resource),
  };
}

export interface AuditChangeRow {
  field: string;
  from: string;
  to: string;
  /** Set instead of the three above when there are no fields to list. */
  note?: string;
}

// What a download keeps of a new record; the screen still lists every field.
const KEY_FIELDS = [
  'Customer Name', 'Vendor Name', 'Display Name', 'Name', 'Status', 'Email', 'Customer Contact Email',
  'Customer Primary Phone', 'Grand Total', 'Amount',
];
const KEY_LINE_FIELD = /^Items \d+ (Item Name|Quantity)$/;

/** The identifying fields of a new record, plus a count of the ones left out. */
function summarise(rows: AuditChangeRow[]): AuditChangeRow[] {
  const kept = rows.filter((r) => KEY_FIELDS.includes(r.field) || KEY_LINE_FIELD.test(r.field));
  const left = rows.length - kept.length;
  if (kept.length === 0 || left === 0) return rows;
  return [...kept, { field: 'Other fields', from: '', to: `${left} more, shown in the Audit Log` }];
}

/** The changed fields of one save, or a note when there are none to show. */
export function changeRows(entry: AuditEntry, names: ReferenceNames): AuditChangeRow[] {
  const note = (text: string) => [{ field: '', from: '', to: '', note: text }];
  const activity = activityOf(entry.action);
  if (activity === 'deleted') return note(recordDeletedMessage(entry));
  const sent = documentSentMessage(entry);
  if (sent) return note(sent);
  const { old, new: next } = extractSnapshots(entry.details);
  const changes = diffSnapshots(old ?? (activity === 'created' ? {} : undefined), next, names);
  if (changes.length === 0) return note('No field changes recorded.');
  // A new record has no old values worth listing.
  const rows = changes.map((c) => ({ field: c.label, from: activity === 'created' ? '' : c.from, to: c.to }));
  return activity === 'created' ? summarise(rows) : rows;
}

export async function fetchAuditExport(filters: AuditFilters): Promise<AuditExportData> {
  const entries: AuditEntry[] = [];
  // Without the lookups, references are written as #id.
  const lookups = lookupService.getCrmLookups().catch(() => undefined);
  let cursor = '';
  do {
    const page = await auditService.list({ ...buildAuditParams(filters, cursor), limit: EXPORT_PAGE_SIZE });
    entries.push(...page.entries);
    cursor = page.nextCursor;
  } while (cursor && entries.length < AUDIT_EXPORT_MAX_ROWS);
  return {
    entries: entries.slice(0, AUDIT_EXPORT_MAX_ROWS),
    names: referenceNames(await lookups),
    truncated: Boolean(cursor),
  };
}
