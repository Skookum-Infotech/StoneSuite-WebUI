// Estimate form field definitions — mirrors lib/invoiceForm.ts's shape,
// adapted to the Estimate backend contract (types/estimate.ts). Field keys
// are UI-facing (mapped to the create/update payload via toCreatePayload, not
// sent to the backend verbatim).

import type { CrmLookups } from '@/services/lookupService';
import type { Estimate, EstimateCreatePayload, EstimateLineInput } from '@/types/estimate';
import { kitFromLine, kitPayload, type KitLabeled } from '@/lib/kitLines';
import { dimensionsFromLine, dimensionsPayload, type LineDimensions } from '@/lib/lineDimensions';
import { thicknessPayload, thicknessText } from '@/lib/lineThickness';

export const PAGE_TABS = [
  { key: 'details', label: 'Details' },
  { key: 'audit', label: 'Audit' },
  { key: 'files', label: 'Files' },
] as const;
export type PageTab = (typeof PAGE_TABS)[number]['key'];

export interface EstimateFormField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'email' | 'tel' | 'number' | 'date' | 'readonly';
  required?: boolean;
  options?: string[];
  /** When set, options are sourced from CrmLookups[lookupKey] (id/name pairs)
   *  instead of the static `options` string list — the field's value becomes
   *  the lookup row's numeric id (as a string), matching the create payload's
   *  *Id fields. */
  lookupKey?: keyof CrmLookups;
  /** For a lookupKey field whose rows carry a `countryId` (states): only show
   *  options where countryId matches the value of this other field. */
  dependsOn?: string;
  placeholder?: string;
  /** Span two grid columns */
  colSpan2?: boolean;
  /** Span all grid columns */
  colSpanFull?: boolean;
  /** Only render when the referenced field is false/unchecked */
  showIfFieldFalse?: string;
  /** Render disabled (visible, but not editable) when the named checkbox
   *  field is checked — used for a field currently mirroring another one's
   *  value ("same as billing") rather than being independently set. */
  disabledIfFieldTrue?: string;
  /** Textarea row count (only used when type === 'textarea') */
  rows?: number;
  /** Small helper line rendered under the field */
  hint?: string;
  /** Native min/max for type: 'number' fields */
  min?: number;
  max?: number;
}

// ── Form section field definitions ───────────────────────────────────────────

export const PRIMARY_INFO_FIELDS: EstimateFormField[] = [
  {
    key: 'estimate_status',
    label: 'Estimate Status',
    type: 'readonly',
    placeholder: 'Draft',
  },
  {
    key: 'estimate_doc_num',
    label: 'Estimate #',
    type: 'readonly',
    placeholder: 'Auto-generated',
  },
  {
    key: 'purchase_doc_num',
    label: 'Purchase Order #',
    type: 'text',
    placeholder: 'Enter PO number',
  },
  {
    key: 'reference_number',
    label: 'Reference #',
    type: 'text',
    placeholder: 'Enter a reference number',
  },
  {
    key: 'estimate_date',
    label: 'Estimate Date',
    type: 'date',
    required: true,
  },
  {
    key: 'valid_until',
    label: 'Valid Until',
    type: 'date',
    hint: 'Leave blank if this estimate has no expiration date.',
  },
  {
    key: 'sales_tax_pct',
    label: 'Sales Tax %',
    type: 'number',
    placeholder: '0.00',
    min: 0,
    max: 100,
  },
  {
    key: 'currency_id',
    label: 'Currency',
    type: 'select',
    lookupKey: 'currencies',
  },
  {
    key: 'memo',
    label: 'Memo',
    type: 'textarea',
    placeholder: 'Notes related to this estimate…',
    colSpanFull: true,
  },
];

// bill_customer/bill_customer_uuid are handled by a dedicated customer picker
// (CustomerPicker) in AddEstimatePage, not the generic EstimateSectionGrid —
// a customer is a searchable record, not a static lookup list.
export const BILL_TO_FIELDS: EstimateFormField[] = [
  {
    key: 'bill_attn',
    label: 'Attn:',
    type: 'text',
    placeholder: 'Authorized contact person',
  },
  {
    key: 'bill_address1',
    label: 'Address Line 1',
    type: 'textarea',
    rows: 2,
    colSpan2: true,
    required: true,
    placeholder: '123 Main Street',
  },
  {
    key: 'bill_address2',
    label: 'Address Line 2',
    type: 'textarea',
    rows: 2,
    colSpan2: true,
    placeholder: 'Apt, suite, floor, etc.',
  },
  {
    key: 'bill_suite',
    label: 'Suite / Unit #',
    type: 'text',
    placeholder: 'Suite 100',
  },
  { key: 'bill_city', label: 'City', type: 'text', required: true, placeholder: 'City' },
  { key: 'bill_country', label: 'Country', type: 'select', required: true, lookupKey: 'countries' },
  { key: 'bill_state', label: 'State', type: 'select', required: true, lookupKey: 'states', dependsOn: 'bill_country' },
  {
    key: 'bill_zip',
    label: 'Zip / Postal Code',
    type: 'text',
    required: true,
    placeholder: '12345',
  },
  {
    key: 'bill_phone',
    label: 'Phone',
    type: 'tel',
    placeholder: '+1 (555) 000-0000',
  },
  {
    key: 'bill_fax',
    label: 'Fax',
    type: 'tel',
    placeholder: '+1 (555) 000-0000',
  },
  {
    key: 'bill_email',
    label: 'Email',
    type: 'email',
    placeholder: 'billing@company.com',
  },
  {
    key: 'payment_terms',
    label: 'Payment Terms',
    type: 'select',
    lookupKey: 'paymentTerms',
  },
  {
    key: 'price_level',
    label: 'Price Level',
    type: 'select',
    lookupKey: 'priceLevels',
  },
];

export const SHIP_TO_FIELDS: EstimateFormField[] = [
  {
    key: 'ship_same_as_bill',
    label: 'Is Same as Billing Customer',
    type: 'checkbox',
    colSpanFull: true,
  },
  {
    key: 'ship_customer',
    label: 'Shipping Customer',
    type: 'text',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: 'Shipping customer name',
  },
  {
    key: 'ship_attn',
    label: 'Attn:',
    type: 'text',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: 'Authorized contact person',
  },
  {
    key: 'ship_address1',
    label: 'Address Line 1',
    type: 'textarea',
    rows: 2,
    disabledIfFieldTrue: 'ship_same_as_bill',
    colSpan2: true,
    required: true,
    placeholder: '123 Main Street',
  },
  {
    key: 'ship_address2',
    label: 'Address Line 2',
    type: 'textarea',
    rows: 2,
    disabledIfFieldTrue: 'ship_same_as_bill',
    colSpan2: true,
    placeholder: 'Apt, suite, floor, etc.',
  },
  {
    key: 'ship_suite',
    label: 'Suite / Unit #',
    type: 'text',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: 'Suite 100',
  },
  {
    key: 'ship_city',
    label: 'City',
    type: 'text',
    disabledIfFieldTrue: 'ship_same_as_bill',
    required: true,
    placeholder: 'City',
  },
  {
    key: 'ship_country',
    label: 'Country',
    type: 'select',
    disabledIfFieldTrue: 'ship_same_as_bill',
    required: true,
    lookupKey: 'countries',
  },
  {
    key: 'ship_state',
    label: 'State',
    type: 'select',
    disabledIfFieldTrue: 'ship_same_as_bill',
    required: true,
    lookupKey: 'states',
    dependsOn: 'ship_country',
  },
  {
    key: 'ship_zip',
    label: 'Zip / Postal Code',
    type: 'text',
    disabledIfFieldTrue: 'ship_same_as_bill',
    required: true,
    placeholder: '12345',
  },
  {
    key: 'ship_phone',
    label: 'Phone',
    type: 'tel',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: '+1 (555) 000-0000',
  },
  {
    key: 'ship_fax',
    label: 'Fax',
    type: 'tel',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: '+1 (555) 000-0000',
  },
  {
    key: 'ship_email',
    label: 'Email',
    type: 'email',
    disabledIfFieldTrue: 'ship_same_as_bill',
    placeholder: 'shipping@company.com',
  },
];

// sales_rep/customer_owner are employee references — sourced from the
// `employees` lookup rather than free text, matching salesRepEmployeeId /
// ownerEmployeeId (employee FKs) on the create payload.
export const SALES_INFO_FIELDS: EstimateFormField[] = [
  {
    key: 'sales_rep',
    label: 'Sales Rep',
    type: 'select',
    lookupKey: 'employees',
  },
  {
    key: 'customer_owner',
    label: 'Customer Owner',
    type: 'select',
    lookupKey: 'employees',
  },
];

// ── Items sub-tab ─────────────────────────────────────────────────────────────

// Unlike Sales Order, the Estimate backend has no per-line free-text sku/
// itemName/unitCode/taxPercent override — a line is either a catalog pick
// (inventoryItemUuid; server snapshots sku/name/unit) or free text. The
// backend's `description` field is independent of `itemName`: an explicit
// `itemDescription` is always sent when set (letting a catalog pick's
// description be overridden, or a free-text line carry detail beyond its
// name); if left blank on a free-text line, `itemName` is sent as the
// description instead, since the backend requires one there (see
// toLineInput). Per-line tax always follows the header's Sales Tax % (no
// tax-rate picker UI yet), so `total` is computed from the header rate, not
// a per-line one.
export interface EstimateLineItem extends KitLabeled, LineDimensions {
  id: string;
  lineNo: number;
  itemName: string;
  itemDescription: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  amount: string;   // calculated
  total: string;    // calculated, using the header's Sales Tax %
  /** Catalog reference — set when the line was picked from the inventory
   *  catalog (maps to the create payload's `inventoryItemUuid`). Absent for
   *  free-text lines. Display-only sku/units below come from the pick. */
  inventoryItemUuid?: string;
  itemSku?: string;
  units?: string;
}

export const EMPTY_LINE_ITEM: Omit<EstimateLineItem, 'id' | 'lineNo'> = {
  itemName: '',
  itemDescription: '',
  quantity: '',
  unitPrice: '',
  discount: '0',
  amount: '',
  total: '',
};

/** Clamps a percent field (discount) to [0, 100] as the user types, mirroring
 *  the backend's range check. Needed because rows in the items table commit
 *  via a button click, not a native form submit, so an `<input min max>`
 *  alone never blocks an out-of-range value. */
export function clampPercent(raw: string): string {
  if (raw === '') return raw;
  const n = parseFloat(raw);
  if (Number.isNaN(n)) return raw;
  const clamped = Math.min(100, Math.max(0, n));
  return clamped === n ? raw : String(clamped);
}

/** Client-side estimate of a line's amount/total, using the header's Sales
 *  Tax % (the backend defaults every line to that rate unless a taxRateId is
 *  set, which this form doesn't yet expose — see EstimateLineItem doc). */
export function calcLineItem(
  item: Pick<EstimateLineItem, 'quantity' | 'unitPrice' | 'discount'>,
  headerTaxPercent: number,
): { amount: string; total: string } {
  const qty = parseFloat(item.quantity) || 0;
  const price = parseFloat(item.unitPrice) || 0;
  const disc = parseFloat(item.discount) || 0;
  const amount = qty * price * (1 - disc / 100);
  const total = amount * (1 + (headerTaxPercent || 0) / 100);
  return {
    amount: qty && price ? amount.toFixed(2) : '',
    total: qty && price ? total.toFixed(2) : '',
  };
}

// ── Status catalog (backend spec §7 — fixed, forward-only state machine) ─────

/** Every `lkp_record_status` row seeded for the ESTM record type. The backend
 *  (`estimate.ValidateTransition`) is the source of truth for which moves are
 *  actually legal from a given status — this list only drives the Edit page's
 *  "change status" select; an illegal pick is rejected server-side with a
 *  409, surfaced as a normal save error. There is no "Accepted" status:
 *  acceptance is expressed by converting the estimate into a quote, which
 *  does not require a status change here. */
export const ESTIMATE_STATUS_CODES: { code: string; label: string }[] = [
  { code: 'DRFT', label: 'Draft' },
  { code: 'PAPV', label: 'Pending Approval' },
  { code: 'APPV', label: 'Approved' },
  { code: 'SENT', label: 'Sent' },
  { code: 'RJCT', label: 'Rejected' },
  { code: 'EXPR', label: 'Expired' },
  { code: 'CANC', label: 'Cancelled' },
];

/** Legal next-moves per status — mirrors the backend estimate/transitions.go
 *  `allowedTransitions` (spec §7). Terminal statuses (RJCT, EXPR, CANC) map to
 *  an empty list. The backend (ValidateTransition) stays authoritative; an
 *  illegal pick is rejected with 409, so this only keeps the UI from offering
 *  one. */
export const ESTIMATE_ALLOWED_TRANSITIONS: Record<string, string[]> = {
  DRFT: ['PAPV', 'CANC'],
  PAPV: ['APPV', 'DRFT', 'CANC'],
  APPV: ['SENT', 'CANC'],
  SENT: ['RJCT', 'EXPR', 'CANC'],
  RJCT: [],
  EXPR: [],
  CANC: [],
};

/** Button label for the DRFT->PAPV edge — action-verb phrasing ("Submit for
 *  Approval") instead of the bare destination-status label, since picking it
 *  doesn't necessarily land on Pending Approval: with no approver configured
 *  for PAPV, the backend (estimate/store_transition.go) auto-skips straight
 *  to Approved. Every other pair keeps its plain status label. */
export function estimateTransitionLabel(from: string, to: string): string {
  if (from === 'DRFT' && to === 'PAPV') return 'Submit for Approval';
  return ESTIMATE_STATUS_CODES.find((s) => s.code === to)?.label ?? to;
}

/** Status badge color, keyed by the human label (matches
 *  ESTIMATE_STATUS_CODES' labels) — shared by the list table, detail page,
 *  and status control. */
export const ESTIMATE_STATUS_COLORS: Record<string, string> = {
  Draft: '#a8a29e',
  'Pending Approval': '#f59e0b',
  Approved: '#3b82f6',
  Sent: '#6366f1',
  Rejected: '#ef4444',
  Expired: '#78716c',
  Cancelled: '#78716c',
};

/** Statuses from which "Convert to Quote" is offered — an estimate has to
 *  have cleared internal approval and/or reached the customer before it can
 *  become a quote. Hidden on Draft/Pending Approval (not ready) and the
 *  terminal statuses (dead ends). */
export const ESTIMATE_CONVERTIBLE_STATUSES = new Set(['APPV', 'SENT']);

/** Statuses `estimateService.updateEstimate` rejects edits against
 *  (estimate/store_update.go — "A rejected, expired, or cancelled estimate
 *  cannot be edited."). */
export const ESTIMATE_TERMINAL_STATUSES = new Set(['RJCT', 'EXPR', 'CANC']);

/** Whether the estimate's current status is awaiting sign-off (AD-8) — while
 *  true, every transition 409s (estimate/store_transition.go: ErrApprovalRequired)
 *  until a configured approver (or a super admin override) calls
 *  estimateService.approve, regardless of who's asking or which target they
 *  pick. Prefers the live `gated` flag from GET (recomputed server-side from
 *  the *current* approver config every read, so it correctly flips false the
 *  moment an admin empties the approver list out from under an estimate
 *  already sitting in "pending" — at that point Transition no longer blocks
 *  either, so anyone with estimate:transition can move it forward directly).
 *  List rows don't carry `gated` (too expensive to compute per search result)
 *  so they fall back to the stored approvalStatus flag, which is a fine
 *  approximation for a table cell. */
export function needsApproval(estimate: Pick<Estimate, 'approvalStatus'> & { gated?: boolean }): boolean {
  return estimate.gated ?? estimate.approvalStatus === 'pending';
}

/** Client-side precondition check for the "Send to Customer" quick action
 *  (Estimate detail page). Mirrors the backend's own requirement — the
 *  generic document/send endpoint 400s "At least one recipient is required"
 *  when billing.email is blank and no `to` override is supplied — plus two
 *  UX-only checks (customer, line items) so the user gets one inline list of
 *  problems instead of a raw 400 after opening the confirm dialog. Not
 *  status-gated: available regardless of estimate.statusCode. */
export function validateForSend(
  estimate: Pick<Estimate, 'customer' | 'items' | 'billing'>,
): string[] {
  const errors: string[] = [];
  if (!estimate.customer?.id) errors.push('A customer is required.');
  if (!estimate.items || estimate.items.length === 0) errors.push('At least one line item is required.');
  if (!estimate.billing?.email?.trim()) errors.push('A billing email is required to send this estimate.');
  return errors;
}

// ── Form defaults ─────────────────────────────────────────────────────────────

export function estimateDefaults(): Record<string, unknown> {
  const today = new Date().toISOString().split('T')[0];
  return {
    estimate_date: today,
    estimate_status: 'Draft',
    ship_same_as_bill: false,
    sales_tax_pct: '0',
  };
}

// ── Payload mapping (UI form state -> backend create contract) ───────────────

function toNum(v: unknown, fallback = 0): number {
  const n = parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
}

function toIntOrNull(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

/** Maps one editable line row to the create/update contract's line shape. An
 *  explicit `itemDescription` always wins (overrides a catalog item's own
 *  description, or supplies detail for a free-text line); otherwise a
 *  catalog line (`inventoryItemUuid` set) sends no description — the server
 *  snapshots the catalog item's own — while a free-text line falls back to
 *  `itemName`, since the backend requires a description there (see
 *  EstimateLineItem doc). */
function toLineInput(item: EstimateLineItem, lineNo: number): EstimateLineInput {
  return {
    lineNumber: lineNo,
    inventoryItemUuid: item.inventoryItemUuid || undefined,
    description: (item.itemDescription || '').trim()
      || (item.inventoryItemUuid ? undefined : (item.itemName || undefined)),
    quantity: toNum(item.quantity),
    unitPrice: toNum(item.unitPrice),
    discountPercent: toNum(item.discount),
    ...kitPayload(item),
    ...dimensionsPayload(item, item.units),
    thickness: thicknessPayload(item.thickness, item.units),
  };
}

/** Maps the AddEstimatePage form state + line items to the backend's
 *  `EstimateCreatePayload`. `customerUuid` comes from the CustomerPicker's
 *  selection (stored under `customer_uuid` in form state) — the free-text
 *  billing display name is never sent, only the id. Status is intentionally
 *  omitted: every new estimate starts at DRFT server-side; status changes go
 *  through the `/transition` endpoint. */
export function toCreatePayload(
  data: Record<string, unknown>,
  lineItems: EstimateLineItem[],
  customFields: Record<string, unknown> = {},
): EstimateCreatePayload {
  const shipSameAsBilling = Boolean(data.ship_same_as_bill);

  return {
    customerUuid: toStr(data.customer_uuid),
    poNumber: toStr(data.purchase_doc_num),
    referenceNumber: toStr(data.reference_number),
    estimateDate: toStr(data.estimate_date),
    validUntil: toStr(data.valid_until) || undefined,
    paymentTermsId: toIntOrNull(data.payment_terms),
    priceLevelId: toIntOrNull(data.price_level),
    currencyId: toIntOrNull(data.currency_id),
    salesRepEmployeeId: toIntOrNull(data.sales_rep),
    ownerEmployeeId: toIntOrNull(data.customer_owner),
    salesTaxPercent: toNum(data.sales_tax_pct),
    memo: toStr(data.memo),
    shipSameAsBilling,
    billing: {
      attention: toStr(data.bill_attn),
      addrLine1: toStr(data.bill_address1),
      addrLine2: toStr(data.bill_address2),
      suiteUnit: toStr(data.bill_suite),
      city: toStr(data.bill_city),
      stateId: toIntOrNull(data.bill_state),
      countryId: toIntOrNull(data.bill_country),
      zip: toStr(data.bill_zip),
      phone: toStr(data.bill_phone),
      fax: toStr(data.bill_fax),
      email: toStr(data.bill_email),
    },
    shipping: shipSameAsBilling ? undefined : {
      customerName: toStr(data.ship_customer),
      attention: toStr(data.ship_attn),
      addrLine1: toStr(data.ship_address1),
      addrLine2: toStr(data.ship_address2),
      suiteUnit: toStr(data.ship_suite),
      city: toStr(data.ship_city),
      stateId: toIntOrNull(data.ship_state),
      countryId: toIntOrNull(data.ship_country),
      zip: toStr(data.ship_zip),
      phone: toStr(data.ship_phone),
      fax: toStr(data.ship_fax),
      email: toStr(data.ship_email),
    },
    customFields,
    items: lineItems.map((item, i) => toLineInput(item, i + 1)),
  };
}

/** id-or-empty for a lookupKey <select>'s bound value: null/undefined must
 *  render as "— Select —" (empty string), never "0" or "null". */
function idOrEmpty(id: number | null | undefined): string {
  return id === null || id === undefined ? '' : String(id);
}

/** Maps a loaded Estimate (GET response) back to the Edit form's state — the
 *  inverse of toCreatePayload. Customer is returned separately since it's
 *  driven by CustomerPicker's own state, not a plain form field. */
export function fromEstimate(estimate: Estimate): {
  data: Record<string, unknown>;
  lineItems: EstimateLineItem[];
  customer: { id: string; name: string };
  customFieldValues: Record<string, unknown>;
} {
  const data: Record<string, unknown> = {
    estimate_status: estimate.status,
    estimate_doc_num: estimate.estimateNumber,
    purchase_doc_num: estimate.poNumber ?? '',
    reference_number: estimate.referenceNumber ?? '',
    estimate_date: estimate.estimateDate,
    valid_until: estimate.validUntil ?? '',
    sales_tax_pct: String(estimate.salesTaxPercent ?? 0),
    currency_id: idOrEmpty(estimate.currencyId),
    memo: estimate.memo ?? '',
    bill_attn: estimate.billing.attention ?? '',
    bill_address1: estimate.billing.addrLine1 ?? '',
    bill_address2: estimate.billing.addrLine2 ?? '',
    bill_suite: estimate.billing.suiteUnit ?? '',
    bill_city: estimate.billing.city ?? '',
    bill_state: idOrEmpty(estimate.billing.stateId),
    bill_country: idOrEmpty(estimate.billing.countryId),
    bill_zip: estimate.billing.zip ?? '',
    bill_phone: estimate.billing.phone ?? '',
    bill_fax: estimate.billing.fax ?? '',
    bill_email: estimate.billing.email ?? '',
    payment_terms: idOrEmpty(estimate.paymentTermsId),
    price_level: idOrEmpty(estimate.priceLevelId),
    ship_same_as_bill: estimate.shipSameAsBilling,
    ship_customer: estimate.shipping.customerName ?? '',
    ship_attn: estimate.shipping.attention ?? '',
    ship_address1: estimate.shipping.addrLine1 ?? '',
    ship_address2: estimate.shipping.addrLine2 ?? '',
    ship_suite: estimate.shipping.suiteUnit ?? '',
    ship_city: estimate.shipping.city ?? '',
    ship_state: idOrEmpty(estimate.shipping.stateId),
    ship_country: idOrEmpty(estimate.shipping.countryId),
    ship_zip: estimate.shipping.zip ?? '',
    ship_phone: estimate.shipping.phone ?? '',
    ship_fax: estimate.shipping.fax ?? '',
    ship_email: estimate.shipping.email ?? '',
    sales_rep: idOrEmpty(estimate.salesRepEmployeeId),
    customer_owner: idOrEmpty(estimate.ownerEmployeeId),
  };

  const lineItems: EstimateLineItem[] = estimate.items.map((line, i) => ({
    id: `existing-${i}`,
    lineNo: line.lineNumber,
    // Free-text lines saved before the backend snapshotted item_name from
    // the description (estimate/store_create.go resolveLines) round-trip
    // with an empty itemName — fall back to description so the Edit page
    // doesn't reject the line as having neither a catalog item nor a name.
    itemName: line.itemName || line.description,
    itemDescription: line.description ?? '',
    itemSku: line.sku,
    units: line.unitCode,
    quantity: String(line.quantity),
    unitPrice: String(line.unitPrice),
    discount: String(line.discountPercent),
    amount: line.lineSubtotal.toFixed(2),
    total: line.lineTotal.toFixed(2),
    inventoryItemUuid: line.inventoryItemId ?? undefined,
    ...kitFromLine(line),
    ...dimensionsFromLine(line),
    thickness: thicknessText(line.thickness),
  }));

  return {
    data,
    lineItems,
    customer: { id: estimate.customer.id, name: estimate.customer.name },
    customFieldValues: estimate.customFields ?? {},
  };
}

// -- Forward move the Detail page offers as a header button -----------------

/** The estimate's legal next-moves: its own `nextStatusCodes` when loaded (the
 *  backend's view, with an approval checkpoint nobody is configured to approve
 *  collapsed out), else the static map. */
export function estimateNextCodes(estimate: Pick<Estimate, 'statusCode'> & { nextStatusCodes?: string[] }): string[] {
  return estimate.nextStatusCodes ?? ESTIMATE_ALLOWED_TRANSITIONS[estimate.statusCode] ?? [];
}

/** Whether the estimate may be emailed to the customer *for the first time*: only
 *  when landing on Sent is a legal next move, i.e. it is Approved, or it is
 *  Draft in a tenant with nobody configured to approve estimates (the backend then
 *  collapses the checkpoint out of Draft's moves). A Draft awaiting approval
 *  must not be sendable -- doing so hands the document to the customer from
 *  behind the approval gate and leaves the record in Draft, since the move to
 *  Sent it tries afterwards is illegal. */
export function canSendEstimate(estimate: Pick<Estimate, 'statusCode'> & { nextStatusCodes?: string[] }): boolean {
  return estimateNextCodes(estimate).includes('SENT');
}

/** Statuses in which the customer already holds the estimate, so emailing it again
 *  is a resend or a reminder rather than the first send. A rejected or expired
 *  estimate stays here: the customer has it, and chasing it is legitimate. */
export const ESTIMATE_SENT_STATUSES: ReadonlySet<string> = new Set(['SENT', 'RJCT', 'EXPR']);

/** Whether the "Resend to Customer" quick action applies -- the estimate has
 *  already gone out at least once. Before that there is nothing to resend, and
 *  offering it would be a second, ungated way around `canSendEstimate`. */
export function canResendEstimate(estimate: Pick<Estimate, 'statusCode'>): boolean {
  return ESTIMATE_SENT_STATUSES.has(estimate.statusCode);
}
