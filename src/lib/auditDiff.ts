import { humanizeToken } from '@/lib/auditLog';
import { referenceKind, type ReferenceNames } from '@/lib/auditNames';

export interface AuditFieldChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

type Snapshot = Record<string, unknown>;

const EMPTY_VALUE_LABEL = '—';
const MAX_ARRAY_PREVIEW = 3;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// Bookkeeping keys that change on every write or carry no meaning for a reader.
const NOISY_KEYS = new Set([
  'id',
  'tenant_id',
  'tenantId',
  'created_at',
  'createdAt',
  'updated_at',
  'updatedAt',
  'created_by',
  'createdBy',
  'updated_by',
  'updatedBy',
  'version',
  // Set by the system from other fields.
  'is_approved',
  'isApproved',
  'record_type',
]);

// The fields that identify a line item which was added or removed whole.
const LINE_SUMMARY_KEYS = new Set(['itemName', 'description', 'quantity', 'unitPrice', 'lineTotal']);
const DIGITS_ONLY = /^\d+$/;

// "items.3.qty" -> "items.3": the path up to the last all-digit segment that has
// a field after it. Segment scan, not a regex, so it stays linear on any input.
function linePrefix(path: string): string | undefined {
  const parts = path.split('.');
  for (let i = parts.length - 2; i >= 1; i--) {
    if (DIGITS_ONLY.test(parts[i])) return parts.slice(0, i + 1).join('.');
  }
  return undefined;
}
// Words a field name abbreviates.
const LABEL_FIXES: [RegExp, string][] = [
  [/\bSku\b/, 'SKU'],
  [/\bPo\b/, 'PO'],
  [/\bCrm Status Name\b/, 'Status'],
  [/\bAddr Line(\d)\b/, 'Address Line $1'],
  [/\bAddr\b/, 'Address'],
  [/\bPhonenum\b/, 'Phone'],
];

// Internal references: a raw id means nothing to a reader.
const ID_KEY = /(Id|Uuid|_id|_uuid)$/;
const UUID_VALUE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Field containers that add nothing to a label.
// Captures the part before `code`, and its case, to find the matching name.
const STATUS_CODE_KEY = /(status_?)([cC])ode$/i;
const CONTAINER_PREFIX = /^(coreFields|customFields)\./;

const isPlainObject = (v: unknown): v is Snapshot =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Pulls the `old` / `new` snapshots out of a global audit entry's `details` blob. */
export function extractSnapshots(details: unknown): { old?: Snapshot; new?: Snapshot } {
  if (!isPlainObject(details)) return {};
  const oldVal = details.old ?? details.old_value ?? details.oldValue;
  const newVal = details.new ?? details.new_value ?? details.newValue;
  return {
    old: isPlainObject(oldVal) ? oldVal : undefined,
    new: isPlainObject(newVal) ? newVal : undefined,
  };
}

function flatten(obj: Snapshot, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const merge = (child: Snapshot, path: string) =>
    flatten(child, path).forEach((v, k) => out.set(k, v));
  for (const [key, val] of Object.entries(obj)) {
    if (NOISY_KEYS.has(key) || (ID_KEY.test(key) && !referenceKind(key))) continue;
    if (typeof val === 'string' && UUID_VALUE.test(val)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(val)) {
      merge(val, path);
    } else if (Array.isArray(val) && val.some(isPlainObject)) {
      // Line items are compared field by field, numbered from 1.
      val.forEach((item, i) => {
        if (isPlainObject(item)) merge(item, `${path}.${i + 1}`);
      });
    } else {
      out.set(path, val);
    }
  }
  return out;
}

/** Human-readable rendering of one audit value. */
export function formatAuditValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return EMPTY_VALUE_LABEL;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    if (ISO_DATE_TIME.test(val)) {
      const d = new Date(val);
      if (!Number.isNaN(d.getTime())) return d.toLocaleString();
    }
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return EMPTY_VALUE_LABEL;
    const shown = val.slice(0, MAX_ARRAY_PREVIEW).map(formatAuditValue).join(', ');
    return val.length > MAX_ARRAY_PREVIEW ? `${shown} (+${val.length - MAX_ARRAY_PREVIEW} more)` : shown;
  }
  return String(val);
}

/** Label for a (possibly dotted / camelCase) key, e.g. `salesTaxPercent` -> `Sales Tax Percent`. */
export function fieldLabel(path: string): string {
  const spaced = path.replace(CONTAINER_PREFIX, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2');
  const label = LABEL_FIXES.reduce((text, [from, to]) => text.replace(from, to), humanizeToken(spaced));
  // A named reference reads as what it points at: `Billing State`, not `... Id`.
  const isReference = referenceKind(path.slice(path.lastIndexOf('.') + 1));
  return isReference ? label.replace(/( Employee)? Id$/, '') : label;
}

/**
 * Returns only the fields whose value differs between the two snapshots.
 * Without both snapshots there is nothing to compare; for a create or delete,
 * pass `{}` as the missing side to list every field.
 */
export function diffSnapshots(
  oldVal?: Snapshot,
  newVal?: Snapshot,
  names: ReferenceNames = {},
): AuditFieldChange[] {
  if (!oldVal || !newVal) return [];
  const before = flatten(oldVal);
  const after = flatten(newVal);
  // The state's name is shown as "status"; its code would repeat it.
  if (before.has('status') || after.has('status')) {
    before.delete('statusCode');
    after.delete('statusCode');
  }
  const keys = new Set([...before.keys(), ...after.keys()]);
  // Likewise `crm_status_code` next to `crm_status_name`.
  for (const key of keys) {
    const name = key.replace(STATUS_CODE_KEY, (_, stem, c) => `${stem}${c === 'C' ? 'N' : 'n'}ame`);
    if (name !== key && keys.has(name)) keys.delete(key);
  }
  const oldLines = linePrefixes(before);
  const newLines = linePrefixes(after);
  const changes: AuditFieldChange[] = [];
  for (const field of keys) {
    const key = field.slice(field.lastIndexOf('.') + 1);
    const line = linePrefix(field);
    const wholeLine = line !== undefined && oldLines.has(line) !== newLines.has(line);
    if (wholeLine && !LINE_SUMMARY_KEYS.has(key)) continue;
    const a = formatFull(withName(key, before.get(field), names));
    const b = formatFull(withName(key, after.get(field), names));
    if (a === b) continue;
    changes.push({ field, label: fieldLabel(field), from: a, to: b });
  }
  return changes;
}

function linePrefixes(fields: Map<string, unknown>): Set<string> {
  const out = new Set<string>();
  for (const key of fields.keys()) {
    const line = linePrefix(key);
    if (line) out.add(line);
  }
  return out;
}

// A reference is shown by name, or as #id when its name is not known.
function withName(key: string, val: unknown, names: ReferenceNames): unknown {
  const kind = referenceKind(key);
  if (!kind || (typeof val !== 'number' && typeof val !== 'string')) return val;
  const id = String(val);
  if (id === '' || id === '0') return null;
  return names[kind]?.[id] ?? (/^\d+$/.test(id) ? `#${id}` : val);
}

// Lists are compared and shown whole, so a change past the preview still shows.
function formatFull(val: unknown): string {
  if (Array.isArray(val) && val.length > 0) return val.map(formatAuditValue).join(', ');
  return formatAuditValue(val);
}
