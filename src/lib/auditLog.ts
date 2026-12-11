import type { AuditEntry, AuditFilters, AuditQueryParams } from '@/types/audit';

/** Page size requested from the server. The endpoint caps limit at 100. */
export const AUDIT_PAGE_SIZE = 25;

/** Shown on a delete entry instead of the deleted record's values. */
export function recordDeletedMessage(entry: AuditEntry): string {
  const record = [resourceLabel(entry.resource), entry.recordNumber].filter(Boolean).join(' ');
  return `${record} has been deleted. Its details are no longer available.`;
}

export interface SentDocument {
  /** The emailed document's resource and id, from the send entry's details. */
  resource: string;
  recordId: string;
  type: string;
  to: string;
}

/** The document an entry emailed; undefined for every other entry. */
export function sentDocument(entry: AuditEntry): SentDocument | undefined {
  if (entry.action !== 'document.sent') return undefined;
  const details = (entry.details ?? {}) as { to?: unknown; workflowKey?: unknown; recordId?: unknown };
  const resource = typeof details.workflowKey === 'string' ? details.workflowKey : '';
  return {
    resource,
    recordId: typeof details.recordId === 'string' ? details.recordId : '',
    type: resource ? resourceLabel(resource) : 'Document',
    to: Array.isArray(details.to) ? details.to.join(', ') : '',
  };
}

/** What an emailed-document entry says in the downloads. */
export function documentSentMessage(entry: AuditEntry): string | undefined {
  const sent = sentDocument(entry);
  if (!sent) return undefined;
  const document = [sent.type, entry.recordNumber].filter(Boolean).join(' ');
  return `${document} was emailed${sent.to ? ` to ${sent.to}` : ''}.`;
}

/** Label shown when an entry has neither a user nor an employee to credit. */
export const UNKNOWN_ACTOR_LABEL = 'System';

/**
 * Options for the resource filter dropdown: the values the backend writes to
 * `audit_logs.resource`, taken from its audit call sites. Not the RBAC resource
 * catalog (user, role and SSO changes are not audited). Keep in sync when the
 * backend adds an audited module.
 */
export const AUDIT_RESOURCES: { value: string; label: string }[] = [
  { value: 'lead', label: 'Lead' },
  { value: 'prospect', label: 'Prospect' },
  { value: 'customer', label: 'Customer' },
  { value: 'crm_activity', label: 'CRM Activity' },
  { value: 'employee', label: 'Employee' },
  { value: 'inventory_item', label: 'Inventory Item' },
  { value: 'estimate', label: 'Estimate' },
  { value: 'quote', label: 'Quote' },
  { value: 'sales_order', label: 'Sales Order' },
  { value: 'install_appointment', label: 'Install Appointment' },
  { value: 'invoice', label: 'Invoice' },
  { value: 'payment', label: 'Payment' },
  { value: 'credit_memo', label: 'Credit Memo' },
  { value: 'refund', label: 'Refund' },
  { value: 'cash_transfer', label: 'Journal Entry' },
  { value: 'accounting_period', label: 'Accounting Period' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'vendor_transactions', label: 'Vendor Transactions' },
  { value: 'requisition', label: 'Requisition' },
  { value: 'purchase_order', label: 'Purchase Order' },
  { value: 'item_receipt', label: 'Item Receipt' },
  { value: 'vendor_bill', label: 'Vendor Bill' },
  { value: 'vendor_payment', label: 'Vendor Payment' },
  { value: 'vendor_credit', label: 'Vendor Credit' },
  { value: 'expense', label: 'Expense' },
  { value: 'bin_transfer', label: 'Bin Transfer' },
  { value: 'record_attachment', label: 'Attachment' },
  { value: 'document_send', label: 'Document Sent' },
  { value: 'record_email', label: 'Record Email' },
  { value: 'record_email_attachment', label: 'Email Attachment' },
];

/**
 * Options for the action filter dropdown: the values the backend writes to
 * `audit_logs.action`, taken from the same call sites.
 */
export const AUDIT_ACTIONS: { value: string; label: string }[] = [
  { value: 'create', label: 'Create' },
  { value: 'update', label: 'Update' },
  { value: 'delete', label: 'Delete' },
  { value: 'transition', label: 'Transition' },
  { value: 'approve', label: 'Approve' },
  { value: 'reject', label: 'Reject' },
  { value: 'convert', label: 'Convert' },
  { value: 'apply', label: 'Apply' },
  { value: 'unapply', label: 'Unapply' },
  { value: 'payment', label: 'Payment' },
  { value: 'record_payment', label: 'Record Payment' },
  { value: 'unapply_payment', label: 'Unapply Payment' },
  { value: 'post', label: 'Post' },
  { value: 'reverse', label: 'Reverse' },
  { value: 'void', label: 'Void' },
  { value: 'complete', label: 'Complete' },
  { value: 'cancel', label: 'Cancel' },
  { value: 'reschedule', label: 'Reschedule' },
  { value: 'reassign', label: 'Reassign' },
  { value: 'schedule_update', label: 'Schedule Update' },
  { value: 'create_bill', label: 'Create Bill' },
  { value: 'created_from_document', label: 'Created From Document' },
  { value: 'export', label: 'Export' },
  { value: 'close', label: 'Close Period' },
  { value: 'reopen', label: 'Reopen Period' },
  { value: 'ap_lock', label: 'Lock AP' },
  { value: 'ap_unlock', label: 'Unlock AP' },
  { value: 'ar_lock', label: 'Lock AR' },
  { value: 'ar_unlock', label: 'Unlock AR' },
  { value: 'gl_lock', label: 'Lock GL' },
  { value: 'gl_unlock', label: 'Unlock GL' },
  { value: 'calendar_setup', label: 'Calendar Setup' },
  { value: 'generate_fiscal_year', label: 'Generate Fiscal Year' },
  { value: 'document.sent', label: 'Document Sent' },
  { value: 'record_email.replied', label: 'Email Reply' },
  { value: 'record_email.note_added', label: 'Email Note Added' },
  { value: 'record_email.attachment_download', label: 'Email Attachment Download' },
  { value: 'attachment.upload', label: 'Attachment Upload' },
  { value: 'attachment.download', label: 'Attachment Download' },
  { value: 'attachment.delete', label: 'Attachment Delete' },
];

/** Renders a snake_case or dot.separated resource/action token as Title Case. */
export function humanizeToken(token: string): string {
  if (!token) return token;
  return token
    .split(/[_.\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** Display label for a resource value — the curated label, or a humanized fallback. */
export function resourceLabel(value: string): string {
  return AUDIT_RESOURCES.find((r) => r.value === value)?.label ?? humanizeToken(value);
}

export type AuditActivity = 'created' | 'updated' | 'deleted';

const CREATED_ACTIONS = ['create', 'convert', 'created_from_document'];
const DELETED_ACTIONS = ['delete'];

/** The Activity filter and column: every stored action is one of these three. */
export const AUDIT_ACTIVITIES: { value: AuditActivity; label: string }[] = [
  { value: 'created', label: 'Created' },
  { value: 'updated', label: 'Updated' },
  { value: 'deleted', label: 'Deleted' },
];

/** Which activity a stored action counts as; anything else is an update. */
export function activityOf(action: string): AuditActivity {
  if (CREATED_ACTIONS.includes(action)) return 'created';
  if (DELETED_ACTIONS.includes(action)) return 'deleted';
  return 'updated';
}

/** The stored actions behind one activity, for the server's action filter. */
function actionsFor(activity: string): string {
  return AUDIT_ACTIONS.map((a) => a.value)
    .concat(CREATED_ACTIONS.filter((c) => !AUDIT_ACTIONS.some((a) => a.value === c)))
    .filter((a) => activityOf(a) === activity)
    .join(',');
}

/**
 * Converts a `<input type="date">` value to an RFC3339 instant at the start of
 * that local day. Returns undefined for a blank or unparseable value so the
 * param is omitted rather than sent empty.
 */
export function dayStartRfc3339(day: string): string | undefined {
  return dayToRfc3339(day, 'T00:00:00.000');
}

/** As dayStartRfc3339, but the last instant of the day (the range is inclusive). */
export function dayEndRfc3339(day: string): string | undefined {
  return dayToRfc3339(day, 'T23:59:59.999');
}

function dayToRfc3339(day: string, time: string): string | undefined {
  if (!day) return undefined;
  const d = new Date(`${day}${time}`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/**
 * Builds the query params for one page. Blank filters are dropped so the server
 * sees no empty-string filters, and the cursor is forwarded verbatim — it is an
 * opaque keyset token and must never be constructed or mutated client-side.
 */
export function buildAuditParams(filters: AuditFilters, cursor: string): AuditQueryParams {
  const params: AuditQueryParams = { limit: AUDIT_PAGE_SIZE };
  if (filters.resource) params.resource = filters.resource;
  const search = filters.search.trim();
  if (search) {
    params.q = search;
    // So the server can match dates as this browser displays them.
    params.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  if (filters.activity) params.action = actionsFor(filters.activity);
  if (filters.actor) params.actor = filters.actor;
  const from = dayStartRfc3339(filters.from);
  if (from) params.from = from;
  const to = dayEndRfc3339(filters.to);
  if (to) params.to = to;
  if (cursor) params.cursor = cursor;
  return params;
}

/** True when at least one filter is active (drives the "Clear" affordance). */
export function hasActiveFilters(filters: AuditFilters): boolean {
  return Object.values(filters).some((v) => v !== '');
}

/** The user column: the user's email, or `System` when there is none. */
export function actorLabel(entry: AuditEntry): string {
  return entry.actorEmail || UNKNOWN_ACTOR_LABEL;
}

/** Table timestamp in local time, e.g. `09-12-2026, 07:13 PM` (day first). */
export function formatAuditTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour = d.getHours() % 12 || 12;
  const half = d.getHours() < 12 ? 'AM' : 'PM';
  const day = `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
  return `${day}, ${pad(hour)}:${pad(d.getMinutes())} ${half}`;
}
