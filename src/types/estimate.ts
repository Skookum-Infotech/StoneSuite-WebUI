// Estimate module — frontend contract types.
//
// These mirror the dedicated relational Estimate backend module
// (`StoneSuite-Backend/estimate/*.go`, `docs/superpowers/specs/2026-07-14-estimates-quotes-module-design.md`).
// They are intentionally distinct from the generic `WorkflowRecord` used by the
// v1 JSONB CRM router — Estimates are a relational sibling of `sales_order`/
// `invoice` with ordered line items, snapshots, and stored money totals,
// served from `/api/tenant/estimates*`.
import type { FilterClause, SortKey, RecordApprover, ApprovalRejection } from '@/types/tenant';

// ── Create / update inputs (client → server) ─────────────────────────────────

/** Billing or shipping snapshot block. All fields optional; the server fills
 *  gaps from the referenced customer at create time. IDs reference `lkp_state`
 *  / `lkp_country`. */
export interface EstimateAddressInput {
  customerName?: string;
  attention?: string;
  addrLine1?: string;
  addrLine2?: string;
  suiteUnit?: string;
  city?: string;
  stateId?: number | null;
  countryId?: number | null;
  zip?: string;
  phone?: string;
  fax?: string;
  email?: string;
}

/** One estimated line. `inventoryItemUuid` selects a catalog item (server
 *  snapshots its sku/name/unit/price, ignoring `description` unless the
 *  catalog item has none); omit it for a free-text line, in which case
 *  `description` is required and becomes both the line's item name and
 *  description. Per-line tax comes from `taxRateId` (a named `lkp_tax_rate`)
 *  or defaults to the header `salesTaxPercent`. */
export interface EstimateLineInput {
  lineNumber: number;
  inventoryItemUuid?: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRateId?: number | null;
  /** Set on a line added from a kit: the kit's id and the name it had then.
   *  A label only — the server stores it and returns it as kitId / kitName. */
  kitUuid?: string;
  kitName?: string;
  /** Size of one slab and how many slabs the line covers. With length and
   *  width both set the server derives the quantity from them (length x width x
   *  slabs, in the item's area unit), so the quantity sent is then ignored. */
  length?: number;
  width?: number;
  /** The one unit length and width are measured in: mm, cm, in, ft or m. Blank takes
   *  the item's unit, then cm. */
  dimensionUnit?: string;
  slabs?: number;
  /** Thickness of one slab, in `dimensionUnit`. Descriptive only: it never enters the quantity. */
  thickness?: number;
}

export interface EstimateCreatePayload {
  customerUuid: string;
  poNumber?: string;
  referenceNumber?: string;
  estimateDate?: string;       // ISO date "yyyy-mm-dd" — defaults to CURRENT_DATE server-side
  validUntil?: string;         // ISO date "yyyy-mm-dd"
  paymentTermsId?: number | null;
  priceLevelId?: number | null;
  currencyId?: number | null;
  salesRepEmployeeId?: number | null;
  ownerEmployeeId?: number | null;
  salesTaxPercent?: number;
  memo?: string;
  notes?: string;
  internalNotes?: string;
  termsConditions?: string;
  shipSameAsBilling?: boolean;
  billing?: EstimateAddressInput;
  shipping?: EstimateAddressInput;
  shippingCharge?: number;
  adjustment?: number;
  customFields?: Record<string, unknown>;
  items: EstimateLineInput[];
}

/** Update mirrors create minus the customer (an estimate's customer is fixed
 *  after creation). Rejected by the server with a 400 once the estimate has
 *  reached a terminal status (RJCT/EXPR/CANC). */
export type EstimateUpdatePayload = Omit<EstimateCreatePayload, 'customerUuid'> & { expectedVersion?: number };

// ── Responses (server → client) ──────────────────────────────────────────────

export interface EstimateCustomerRef {
  id: string;
  name: string;
}

export interface EstimateLine {
  id: string;
  lineNumber: number;
  inventoryItemId?: string | null;
  sku: string;
  itemName: string;
  description: string;
  unitCode: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxPercent: number;
  lineSubtotal: number;
  lineDiscount: number;
  lineTax: number;
  lineTotal: number;
  /** Set on a line added from a kit (see lib/kitLines.ts): the kit's id and the
   *  name it had when the line was added. */
  kitId?: string;
  kitName?: string;
  /** The slab size and count the line was priced from, when entered that
   *  way; quantity is then their area. */
  length?: number | null;
  width?: number | null;
  /** The unit length and width were measured in. */
  dimensionUnit?: string | null;
  slabs?: number | null;
  /** Thickness of one slab, in `dimensionUnit`. */
  thickness?: number | null;
}

// Full detail response (GET/Create/Update/Transition/Approve). Every field the
// create/update contract accepts round-trips back here too, so the Edit page
// can reload an estimate and re-save it without silently blanking billing/
// shipping or any header field.
export interface Estimate {
  id: string;
  estimateNumber: string;
  status: string;              // human label, e.g. "Draft"
  statusCode: string;          // lkp_record_status code, e.g. "DRFT" — drives transitions
  approvalStatus: string;      // none | pending | approved (AD-8) -- display only, can go stale; use `gated` to decide UI behavior
  nextStatusCodes?: string[];  // legal next-moves right now, with an approval checkpoint nobody is configured to approve collapsed out (the status control's option list)
  gated: boolean;              // authoritative: true iff a live approval gate is currently blocking transitions out of this status
  approvers: RecordApprover[]; // configured approvers for the current status; only populated while gated
  requiredApprovals: number;   // how many sign-offs the current status's quorum needs (e.g. 2)
  approvedCount: number;       // how many of them have signed off so far
  canApprove: boolean;         // whether the requesting user can approve (configured approver OR super admin)
  isOverride: boolean;         // true when canApprove is only true because the user is a super admin, not a configured approver
  callerAlreadyApproved: boolean; // true if the requesting user already signed off this round (quorum may still need others)
  canReject?: boolean;            // whether the requesting user can reject it right now (configured approver OR super admin, while it awaits approval)
  rejection?: ApprovalRejection;  // who rejected it and why -- present while it still sits in the status the rejection left it in
  customer: EstimateCustomerRef;
  estimateDate: string;
  validUntil?: string;
  poNumber?: string;
  referenceNumber?: string;
  memo?: string;
  notes?: string;
  internalNotes?: string;
  termsConditions?: string;
  paymentTermsId: number | null;
  priceLevelId: number | null;
  currencyId: number | null;
  salesRepEmployeeId: number | null;
  ownerEmployeeId: number | null;
  salesTaxPercent: number;
  shipSameAsBilling: boolean;
  billing: EstimateAddressInput;
  shipping: EstimateAddressInput;
  customFields?: Record<string, unknown>;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingCharge: number;
  adjustment: number;
  grandTotal: number;
  createdAt?: string;
  updatedAt?: string;
  items: EstimateLine[];
  /** Optimistic-concurrency version; send back as `expectedVersion`. */
  recordVersion?: number;
}

/** List/search rows are full `Estimate` records server-side (Search returns
 *  `estimate.Estimate[]` with `items` omitted) — this type only names the
 *  subset the table actually renders. */
export type EstimateSummary = Pick<
  Estimate,
  'id' | 'estimateNumber' | 'status' | 'statusCode' | 'approvalStatus' | 'nextStatusCodes' | 'customer' | 'estimateDate' | 'validUntil' | 'grandTotal' | 'createdAt' | 'updatedAt'
>;

/** Search request = the shared `query.Request` plus the optional global-search
 *  term the estimate resolver supports. */
export interface EstimateSearchRequest {
  filters?: FilterClause[];
  sort?: SortKey[];
  limit?: number;
  cursor?: string;
  search?: string;
}

export interface EstimatePage {
  records: EstimateSummary[];
  nextCursor: string;
  hasMore: boolean;
  scope: string;
}
