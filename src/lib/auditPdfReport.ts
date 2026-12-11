// What the Audit Log PDF says: one row per save with its change history, the
// filters in force and the period covered.
import { fmtDate } from '@/lib/pdfBranding';
import { activityAndType, changeRows, localDay } from '@/lib/auditExport';
import { extractSnapshots } from '@/lib/auditDiff';
import type { ReferenceNames } from '@/lib/auditNames';
import {
  AUDIT_ACTIVITIES,
  activityOf,
  actorLabel,
  formatAuditTime,
  resourceLabel,
} from '@/lib/auditLog';
import type { AuditEntry, AuditFilters } from '@/types/audit';

const NOT_SET = 'Not set';
const NO_OLD_VALUE = '—';
const ALL_ENTRIES = 'All entries';
const FILTER_SEPARATOR = '   |   ';
/** The snapshot fields that name a record, best first. */
const NAME_FIELDS = ['displayName', 'name', 'customerName', 'vendorName'];

export interface AuditPdfEntry {
  /** Date over time, in the viewer's time zone. */
  when: string;
  user: string;
  action: string;
  module: string;
  recordNumber: string;
  /** The record's own name, when the saved data has one. */
  recordName: string;
  /** [field, old value, new value] per changed field. */
  changes: string[][];
  /** Shown instead of changes when there are no fields to list. */
  note?: string;
}

export function dateAndTime(at: Date): string {
  const time = formatAuditTime(at.toISOString()).split(', ')[1] ?? '';
  return `${fmtDate(localDay(at))}\n${time}`;
}

const shown = (value: string) => (value === '' || value === '—' ? NOT_SET : value);

// A deleted record's details are not shown, so its name is not either.
function recordName(entry: AuditEntry): string {
  if (activityOf(entry.action) === 'deleted') return '';
  const { old, new: next } = extractSnapshots(entry.details);
  const snapshot = (next ?? old) as Record<string, unknown> | undefined;
  const name = NAME_FIELDS.map((field) => snapshot?.[field]).find((v) => typeof v === 'string' && v !== '');
  return typeof name === 'string' ? name : '';
}

export function auditPdfEntries(entries: AuditEntry[], names: ReferenceNames = {}): AuditPdfEntry[] {
  return entries.map((entry) => {
    const changes = changeRows(entry, names);
    const note = changes[0]?.note;
    const created = activityOf(entry.action) === 'created';
    const { activity, recordType } = activityAndType(entry);
    return {
      when: formatAuditTime(entry.createdAt),
      user: actorLabel(entry),
      action: activity,
      module: recordType,
      recordNumber: entry.recordNumber,
      recordName: recordName(entry),
      // A new record has no old values; a dash shows that is intended.
      changes: note ? [] : changes.map((c) => [c.field, created ? NO_OLD_VALUE : shown(c.from), shown(c.to)]),
      note,
    };
  });
}

/** [label, value] for each filter in force, so a printed copy says what it covers. */
export function auditFilterRows(filters: AuditFilters, userLabel: string): string[][] {
  const activity = AUDIT_ACTIVITIES.find((a) => a.value === filters.activity)?.label ?? '';
  return [
    ['Search', filters.search.trim()],
    ['Record Type', filters.resource ? resourceLabel(filters.resource) : ''],
    ['Activity', activity],
    ['User', filters.actor ? userLabel || 'Selected user' : ''],
    ['From', filters.from ? fmtDate(filters.from) : ''],
    ['To', filters.to ? fmtDate(filters.to) : ''],
  ].filter(([, value]) => value !== '');
}

export function auditFilterSummary(filters: AuditFilters, userLabel: string): string {
  const parts = auditFilterRows(filters, userLabel).map(([label, value]) => `${label}: ${value}`);
  return parts.length > 0 ? parts.join(FILTER_SEPARATOR) : ALL_ENTRIES;
}

/** The dates the entries cover. */
export function auditPeriod(entries: AuditEntry[]): string {
  if (entries.length === 0) return 'No entries';
  const days = entries.map((e) => localDay(new Date(e.createdAt))).sort();
  const first = days[0];
  const last = days[days.length - 1];
  return first === last ? fmtDate(first) : `${fmtDate(first)} – ${fmtDate(last)}`;
}
