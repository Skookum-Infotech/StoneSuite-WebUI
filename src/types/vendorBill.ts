// Vendor Bill module — frontend contract types.
//
// Mirrors the dedicated relational Vendor Bill backend module
// (`StoneSuite-Backend/vendorbill/*.go`,
// `docs/superpowers/specs/2026-08-10-vendor-bill-module-design.md`). The
// accounts-payable mirror of Invoice — a sibling of Estimate/Quote/
// SalesOrder/Invoice/PurchaseOrder, not the generic v1 JSONB CRM router —
// served from `/api/tenant/vendor-bills*`. Unlike Purchase Order, a vendor
// bill has no shipping/address block and carries its own settlement ledger
// (payments) plus optional Purchase Order lineage.
import type { WorkflowBlock } from '@/types/workflow';
import type { FilterClause, RecordApprover, SortKey, ApprovalRejection } from '@/types/tenant';

// ── Create / update inputs (client → server) ─────────────────────────────────

/** One billed line. `inventoryItemUuid` selects a catalog item (server
 *  snapshots its sku/name/description/unit/price/tax); omit it for a
 *  free-text line, in which case `description` is required. On update, echo
 *  back `purchaseOrderItemId` for lines of a converted bill so the PO link and
 *  billed quantity stay correct. */
export interface VendorBillLineInput {
  lineNumber: number;
  inventoryItemUuid?: string;
  /** Source PO line of a converted bill, echoed back on update so editing
   *  keeps the link. Omit for manually added lines; rejected by the backend on create. */
  purchaseOrderItemId?: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRateId?: number | null;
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
  /** Set on a line added from a kit: the kit's id and the name it had then.
   *  A label only — the server stores it and returns it as kitId / kitName. */
  kitUuid?: string;
  kitName?: string;
}

export interface CreateVendorBillPayload {
  vendorUuid: string;
  /** Optional reference to one of the vendor's purchase orders. A plain link:
   *  it copies no lines and records no billed quantity (only the PO's
   *  "Convert to Bill" does). Create-only — fixed after creation like the vendor. */
  purchaseOrderUuid?: string;
  /** Optional: raise the bill for an approved expense claim of this (employee)
   *  vendor. Exclusive with purchaseOrderUuid; create-only. */
  expenseUuid?: string;
  vendorInvoiceNumber?: string;
  referenceNumber?: string;
  billDate?: string;    // ISO date "yyyy-mm-dd" — defaults to CURRENT_DATE server-side
  dueDate?: string;      // ISO date "yyyy-mm-dd"
  paymentTermsId?: number | null;
  currencyId?: number | null;
  ownerEmployeeId?: number | null;
  salesTaxPercent?: number;
  memo?: string;
  notes?: string;
  internalNotes?: string;
  termsConditions?: string;
  adjustment?: number;
  customFields?: Record<string, unknown>;
  items: VendorBillLineInput[];
  /** Save despite a 409 duplicate_document (same vendor invoice number). */
  allowDuplicate?: boolean;
}

/** Update mirrors create minus the vendor and purchase order (a vendor bill's
 *  vendor is fixed after creation — AD-2 — and so is its PO link). Rejected by
 *  the server with a 400 once the bill has left DRFT — recall to draft to edit. */
export type UpdateVendorBillPayload = Omit<CreateVendorBillPayload, 'vendorUuid' | 'purchaseOrderUuid' | 'expenseUuid'> & { expectedVersion?: number };

// ── Responses (server → client) ──────────────────────────────────────────────

export interface VendorBillVendorRef {
  id: string;
  name: string;
  number?: string;
}

/** Flattened {id, number} lineage reference — present when this bill was
 *  created via a purchase order's "Convert to Bill" action (AD-8) or was linked
 *  to one by hand on the create form. */
/** The expense claim a bill was raised from (and, on create, the one it is for). */
export interface VendorBillExpenseRef {
  id: string;
  number: string;
}

export interface VendorBillPurchaseOrderRef {
  id: string;
  number: string;
}

export interface VendorBillLine {
  id: string;
  lineNumber: number;
  inventoryItemId?: string | null;
  purchaseOrderItemId?: string | null;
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
  /** The slab size and count the line was priced from, when entered that
   *  way; quantity is then their area. */
  length?: number | null;
  width?: number | null;
  /** The unit length and width were measured in. */
  dimensionUnit?: string | null;
  slabs?: number | null;
  /** Thickness of one slab, in `dimensionUnit`. */
  thickness?: number | null;
  /** Set on a line added from a kit: the kit's id and the name it had then.
   *  Consecutive lines with the same kitId sit under one kit heading. */
  kitId?: string;
  kitName?: string;
}

/** One live vendor payment application against this bill — read-only. A bill
 *  no longer owns its settlement ledger: money reaches it exclusively through
 *  the Vendor Payment module's application ledger (`vendorpayment.Apply`), so
 *  `GET /vendor-bills/{id}/payments` is an AP reconciliation view, not a
 *  mutation surface. To settle a bill, create or apply a vendor payment. */
export interface VendorBillPaymentEntry {
  vendorPaymentId: string;
  vendorPaymentNumber: string;
  amount: number;
  appliedAt: string;
}

/** One live vendor payment refund against this bill — money the vendor sent
 *  back, which reduces what this bill counts as settled. Also read-only. */
export interface VendorBillRefundEntry {
  vendorPaymentId: string;
  vendorPaymentNumber: string;
  amount: number;
  reason: string;
  refundedAt: string;
}

/** Both halves of `GET /vendor-bills/{id}/payments`. */
export interface VendorBillPaymentLedger {
  payments: VendorBillPaymentEntry[];
  refunds: VendorBillRefundEntry[];
  /** Settlements recorded on the bill itself (e.g. "Marked as paid"). */
  billPayments: VendorBillOwnPayment[];
}

/** A settlement owned by the bill rather than a vendor payment. */
export interface VendorBillOwnPayment {
  id: string;
  amount: number;
  method?: string;
  referenceNumber: string;
  memo: string;
  paidAt: string;
}

/** `lkp_record_status` code for the VBIL record type — the state machine
 *  (spec AD-5): invoice's machine minus SENT, since a bill is received
 *  rather than sent. */
export type VendorBillStatusCode =
  | 'DRFT' | 'PAPV' | 'APPV' | 'PART' | 'ODUE' | 'PAID' | 'VOID';

// Full detail response (GET/Create/Update/Transition/Approve/RecordPayment).
// Every field the create/update contract accepts round-trips back here too,
// so the Edit page can reload a vendor bill and re-save it without silently
// blanking any header field.
export interface VendorBill {
  /** End-to-end flow this record belongs to; see BACKEND_SPEC_workflow_links.md. */
  workflow?: WorkflowBlock;
  id: string;
  vendorBillNumber: string;

  status: string;                     // human label, e.g. "Draft"
  statusCode: VendorBillStatusCode;   // drives the transition button map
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

  vendor: VendorBillVendorRef;
  purchaseOrder?: VendorBillPurchaseOrderRef; // nullable lineage (AD-8)
  /** The expense claim this bill was raised from, when it was. */
  expense?: VendorBillExpenseRef;

  ownerEmployeeId?: number | null;

  vendorInvoiceNumber: string;
  referenceNumber: string;
  billDate: string;
  dueDate?: string;

  paymentTermsId: number | null;
  currencyId: number | null;
  exchangeRate: number;
  salesTaxPercent: number;

  memo: string;
  notes: string;
  internalNotes: string;
  termsConditions: string;

  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  adjustment: number;
  grandTotal: number;

  amountPaid: number;
  balanceDue: number;

  customFields?: Record<string, unknown>;
  items: VendorBillLine[];

  createdAt?: string;
  updatedAt?: string;
  recordVersion?: number;
}

/** List/search rows are full `VendorBill` records server-side with `items`
 *  omitted (mirrors purchaseorder.Search) — this type only names the subset
 *  the table actually renders. */
export type VendorBillSummary = Pick<
  VendorBill,
  | 'id' | 'vendorBillNumber' | 'status' | 'statusCode' | 'approvalStatus' | 'nextStatusCodes'
  | 'vendor' | 'purchaseOrder' | 'vendorInvoiceNumber' | 'billDate' | 'dueDate'
  | 'grandTotal' | 'amountPaid' | 'balanceDue' | 'ownerEmployeeId'
  | 'createdAt' | 'updatedAt'
> & { currencyId?: number | null };

/** Search request = the shared `query.Request` plus the optional global-search
 *  term the vendor bill resolver supports. */
export interface VendorBillSearchRequest {
  filters?: FilterClause[];
  sort?: SortKey[];
  limit?: number;
  cursor?: string;
  search?: string;
}

export interface VendorBillPage {
  records: VendorBillSummary[];
  nextCursor: string;
  hasMore: boolean;
  scope: string;
}
