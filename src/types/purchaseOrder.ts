// Purchase Order module — frontend contract types.
//
// Mirrors the dedicated relational Purchase Order backend module
// (`StoneSuite-Backend/purchaseorder/*.go`,
// `docs/superpowers/specs/2026-07-22-purchase-order-module-design.md`). A
// sibling of Estimate/Quote/SalesOrder/Invoice — not the generic v1 JSONB CRM
// router — served from `/api/tenant/purchase-orders*`. Structurally
// identical to Estimate, with a vendor instead of a customer and a single
// ship-to address instead of a billing/shipping pair.
import type { WorkflowBlock } from '@/types/workflow';
import type { FilterClause, RecordApprover, SortKey, ApprovalRejection } from '@/types/tenant';

// ── Create / update inputs (client → server) ─────────────────────────────────

/** Ship-to (deliver-to) snapshot block. All fields optional; POs carry a
 *  single address — there is no billing block (the bill-to is the tenant
 *  itself). IDs reference `lkp_state` / `lkp_country`. */
export interface PurchaseOrderAddressInput {
  name?: string;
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

/** One ordered line. `inventoryItemUuid` selects a catalog item (server
 *  snapshots its sku/name/description/unit/price/tax); omit it for a
 *  free-text line, in which case `description` is required. `taxRateId` is
 *  accepted by the backend but has no lookup UI yet (mirrors Estimate/Quote/
 *  Invoice/SalesOrder) — every line's tax preview follows the header
 *  `salesTaxPercent` instead. */
export interface PurchaseOrderLineInput {
  lineNumber: number;
  inventoryItemUuid?: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRateId?: number | null;
  /** How many slabs a slab-tracked line is expected to bring — optional and
   *  informational (the quantity, in the item's area unit, is what is priced
   *  and received). Refused for any other line. */
  expectedSlabs?: number;
  /** Size of one slab. With length and width both set — and expectedSlabs
   *  as the slab count — the server derives the quantity from them, so the
   *  quantity sent is then ignored. */
  length?: number;
  width?: number;
  /** Thickness of one slab, in the same unit as length and width. Optional and
   *  descriptive; the slabs put on order when the PO is sent are cut to it. */
  thickness?: number;
  /** The one unit length, width and thickness are measured in: mm, cm, in, ft or m.
   *  Blank takes the item's unit, then inches. */
  dimensionUnit?: string;
  /** Set on a line added from a kit: the kit's id and the name it had then.
   *  A label only — the server stores it and returns it as kitId / kitName. */
  kitUuid?: string;
  kitName?: string;
}

export interface PurchaseOrderCreatePayload {
  vendorUuid: string;
  referenceNumber?: string;
  orderDate?: string;      // ISO date "yyyy-mm-dd" — defaults to CURRENT_DATE server-side
  expectedDate?: string;   // ISO date "yyyy-mm-dd"
  paymentTermsId?: number | null;
  currencyId?: number | null;
  ownerEmployeeId?: number | null;
  salesTaxPercent?: number;
  memo?: string;
  notes?: string;
  internalNotes?: string;
  termsConditions?: string;
  shipTo?: PurchaseOrderAddressInput;
  shippingCharge?: number;
  adjustment?: number;
  customFields?: Record<string, unknown>;
  items: PurchaseOrderLineInput[];
}

/** Update mirrors create minus the vendor (a purchase order's vendor is fixed
 *  after creation — AD-2). Rejected by the server with a 400 once the order
 *  has left DRFT — recall to draft to edit. */
export type PurchaseOrderUpdatePayload = Omit<PurchaseOrderCreatePayload, 'vendorUuid'> & { expectedVersion?: number };

// ── Responses (server → client) ──────────────────────────────────────────────

export interface PurchaseOrderVendorRef {
  id: string;
  name: string;
  number?: string;
}

export interface PurchaseOrderLine {
  id: string;
  lineNumber: number;
  inventoryItemId?: string | null;
  sku: string;
  itemName: string;
  description: string;
  unitCode: string;
  quantity: number;
  /** Cumulative quantity received against this line via Item Receipt — 0
   *  until that module ships (AD-4 receiving hook). */
  qtyReceived: number;
  /** How much of this line existing vendor bills already cover (live,
   *  non-void bills raised from this order). Received minus billed is what a
   *  new bill can still claim. */
  qtyBilled: number;
  unitPrice: number;
  discountPercent: number;
  taxPercent: number;
  lineSubtotal: number;
  lineDiscount: number;
  lineTax: number;
  lineTotal: number;
  /** The catalogue item's tracking mode — `serialized` items are received slab
   *  by slab (Item Receipt), anything else by quantity. Empty on a free-text
   *  line. Live catalogue data, not part of the line's frozen snapshot. */
  tracking?: string;
  /** The buyer's slab count for a slab line, when stated. */
  expectedSlabs?: number | null;
  /** Slabs that live (non-void) receipts have brought in against this line so far. */
  slabsReceived?: number;
  /** The slab size the line was priced from, when entered that way;
   *  quantity is then length x width x expectedSlabs. */
  length?: number | null;
  width?: number | null;
  /** Thickness of one slab, in `dimensionUnit`; null when the line states none. */
  thickness?: number | null;
  /** Set on a line added from a kit: the kit's id and the name it had then.
   *  Consecutive lines with the same kitId sit under one kit heading. */
  kitId?: string;
  kitName?: string;
  /** The unit length, width and thickness were measured in. */
  dimensionUnit?: string | null;
  /** How many of this line's slabs are still On Order in Inventory — put on order
   *  when the PO was sent, not yet arrived on a receipt. */
  slabsOnOrder?: number;
}

/** `lkp_record_status` code for the PORD record type — the fixed, mostly
 *  forward-only state machine (spec AD-5). */
export type PurchaseOrderStatusCode =
  | 'DRFT' | 'PAPV' | 'APPV' | 'SENT' | 'PART' | 'RCVD' | 'CLSD' | 'CANC';

// Full detail response (GET/Create/Update/Transition/Approve). Every field
// the create/update contract accepts round-trips back here too, so the Edit
// page can reload a purchase order and re-save it without silently blanking
// the ship-to block or any header field.
export interface PurchaseOrder {
  /** End-to-end flow this record belongs to; see BACKEND_SPEC_workflow_links.md. */
  workflow?: WorkflowBlock;
  id: string;
  purchaseOrderNumber: string;
  status: string;                       // human label, e.g. "Draft"
  statusCode: PurchaseOrderStatusCode;   // drives the transition button map
  approvalStatus: 'none' | 'pending' | 'approved'; // AD-6
  nextStatusCodes?: string[]; // legal next-moves right now, with an approval checkpoint nobody is configured to approve collapsed out (the status control's option list)
  gated: boolean;
  approvers: RecordApprover[];
  requiredApprovals: number;
  approvedCount: number;
  canApprove: boolean;
  isOverride: boolean;
  callerAlreadyApproved: boolean;
  canReject?: boolean;            // whether the requesting user can reject it right now (configured approver OR super admin, while it awaits approval)
  rejection?: ApprovalRejection;  // who rejected it and why -- present while it still sits in the status the rejection left it in
  vendor: PurchaseOrderVendorRef;
  orderDate: string;
  expectedDate?: string;
  referenceNumber?: string;
  memo?: string;
  notes?: string;
  internalNotes?: string;
  termsConditions?: string;
  paymentTermsId: number | null;
  currencyId: number | null;
  ownerEmployeeId: number | null;
  salesTaxPercent: number;
  shipTo: PurchaseOrderAddressInput;
  customFields?: Record<string, unknown>;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingCharge: number;
  adjustment: number;
  grandTotal: number;
  createdAt?: string;
  updatedAt?: string;
  items: PurchaseOrderLine[];
  /** 0-100 receiving progress, average of each line's received ÷ ordered
   *  (see lib/receivingProgress.ts). Filled on list/search rows only — the
   *  detail response carries the lines, which are the source of truth. */
  receivedPercent?: number;
  /** Optimistic-concurrency version; send back as `expectedVersion`. */
  recordVersion?: number;
}

/** List/search rows are full `PurchaseOrder` records server-side with `items`
 *  omitted (spec §1.1) — this type only names the subset the table actually
 *  renders. */
export type PurchaseOrderSummary = Pick<
  PurchaseOrder,
  | 'id' | 'purchaseOrderNumber' | 'status' | 'statusCode' | 'approvalStatus' | 'nextStatusCodes'
  | 'vendor' | 'orderDate' | 'expectedDate' | 'grandTotal' | 'ownerEmployeeId'
  | 'receivedPercent' | 'createdAt' | 'updatedAt'
>;

/** Search request = the shared `query.Request` plus the optional global-search
 *  term the purchase order resolver supports. */
export interface PurchaseOrderSearchRequest {
  filters?: FilterClause[];
  sort?: SortKey[];
  limit?: number;
  cursor?: string;
  search?: string;
}

export interface PurchaseOrderPage {
  records: PurchaseOrderSummary[];
  nextCursor: string;
  hasMore: boolean;
  scope: string;
}
