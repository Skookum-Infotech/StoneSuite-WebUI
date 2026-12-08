import type { WorkflowBlock } from '@/types/workflow';
import { tenantClient } from '@/api/tenantClient';
import { idempotencyConfig } from '@/api/idempotency';
import type { ApprovalRejection } from '@/types/tenant';
import type { AuditEntry } from '@/services/crmService';
import type { DocumentSendResult } from '@/services/documentService';
import type {
  PurchaseOrder,
  PurchaseOrderCreatePayload,
  PurchaseOrderUpdatePayload,
  PurchaseOrderSearchRequest,
  PurchaseOrderPage,
} from '@/types/purchaseOrder';
import type { VendorBill } from '@/types/vendorBill';

// Purchase Order API wrapper. Talks to the dedicated relational module under
// `/api/tenant/purchase-orders*` (NOT the generic `/api/tenant/crm/*` JSONB
// router) — mirrors estimateService.ts. Every call carries the tenant Bearer
// JWT via `tenantClient`; the server enforces tenancy, RBAC (`purchase_order:*`),
// scope, and IDOR.
const BASE = '/tenant/purchase-orders';

/** A transitioned purchase order plus the vendor-email outcome of a move to SENT. */
export type PurchaseOrderTransitionResult = PurchaseOrder & { emailSent?: boolean; emailError?: string };

export const purchaseOrderService = {
  // Full filter + sort + global search + keyset pagination. Cursors are
  // opaque — pass back what the server returned, never construct one.
  searchPurchaseOrders: (req: PurchaseOrderSearchRequest): Promise<PurchaseOrderPage> =>
    tenantClient
      .post<{
        success: boolean; scope: string; records: PurchaseOrderPage['records'];
        nextCursor: string; hasMore: boolean;
      }>(`${BASE}/search`, req)
      .then((r) => ({
        records: r.data.records ?? [],
        nextCursor: r.data.nextCursor ?? '',
        hasMore: Boolean(r.data.hasMore),
        scope: r.data.scope ?? '',
      })),

  getPurchaseOrder: (uuid: string): Promise<PurchaseOrder> =>
    tenantClient
      .get<{
        success: boolean; workflow?: WorkflowBlock; purchaseOrder: PurchaseOrder; approval?: {
          gated?: boolean; approvers?: PurchaseOrder['approvers']; requiredApprovals?: number; approvedCount?: number;
          canApprove?: boolean; isOverride?: boolean; callerAlreadyApproved?: boolean; canReject?: boolean; rejection?: ApprovalRejection;
        };
      }>(`${BASE}/${uuid}`)
      .then((r) => {
        const a = r.data.approval;
        return {
          ...r.data.purchaseOrder,
          workflow: r.data.workflow ?? r.data.purchaseOrder.workflow,
          gated: a?.gated ?? false,
          approvers: a?.approvers ?? [],
          requiredApprovals: a?.requiredApprovals ?? 0,
          approvedCount: a?.approvedCount ?? 0,
          canApprove: a?.canApprove ?? false,
          isOverride: a?.isOverride ?? false,
          callerAlreadyApproved: a?.callerAlreadyApproved ?? false,
          canReject: a?.canReject ?? false,
          rejection: a?.rejection,
        };
      }),

  createPurchaseOrder: (payload: PurchaseOrderCreatePayload, idempotencyKey?: string): Promise<PurchaseOrder> =>
    tenantClient
      .post<{ success: boolean; purchaseOrder: PurchaseOrder }>(BASE, payload, idempotencyConfig(idempotencyKey))
      .then((r) => r.data.purchaseOrder),

  // DRFT-only server-side — a 400 elsewhere surfaces as a normal save error.
  updatePurchaseOrder: (uuid: string, payload: PurchaseOrderUpdatePayload): Promise<PurchaseOrder> =>
    tenantClient
      .patch<{ success: boolean; purchaseOrder: PurchaseOrder }>(`${BASE}/${uuid}`, payload)
      .then((r) => r.data.purchaseOrder),

  // DRFT/CANC-only server-side.
  deletePurchaseOrder: (uuid: string): Promise<void> =>
    tenantClient.delete(`${BASE}/${uuid}`).then(() => undefined),

  // Status change validated against the server-side transition map; a denied
  // move returns 409 (surface as a blocked-transition message, not a failure).
  // A move to SENT ("Send to Vendor") also emails the vendor server-side and,
  // without `force`, only actually lands once that email is confirmed sent —
  // a failed send rejects the whole call (surface its message; the order
  // wasn't moved). `force` (the admin status dropdown only — the backend
  // drops it from anyone else) moves it regardless; the result then carries
  // emailSent (and emailError when delivery failed) either way.
  transition: (uuid: string, toStatusCode: string, opts?: { force?: boolean }): Promise<PurchaseOrderTransitionResult> =>
    tenantClient
      .post<{ success: boolean; purchaseOrder: PurchaseOrder; emailSent?: boolean; emailError?: string }>(
        `${BASE}/${uuid}/transition`,
        { toStatusCode, ...(opts?.force ? { force: true } : {}) },
      )
      .then((r) => ({ ...r.data.purchaseOrder, emailSent: r.data.emailSent, emailError: r.data.emailError })),

  // Emails the order to its vendor again without changing its status. Only an
  // order the vendor already holds (Sent, Partially Received, Received) may be
  // resent -- anything earlier is refused with 409. RBAC: purchase_order:transition.
  // A repeat with the same idempotencyKey does not email the vendor again.
  resendToVendor: (uuid: string, idempotencyKey: string): Promise<DocumentSendResult> =>
    tenantClient
      .post<{ success: boolean } & DocumentSendResult>(`${BASE}/${uuid}/resend`, {}, idempotencyConfig(idempotencyKey))
      .then((r) => ({
        sendId: r.data.sendId,
        sentTo: r.data.sentTo,
        emailSent: r.data.emailSent,
        emailError: r.data.emailError,
      })),

  // Records one configured approver's sign-off on the PO's current status
  // (AD-6). Rejected with 409 if the status has no approvers configured, or
  // 403 if the caller isn't one of them.
  approve: (uuid: string): Promise<PurchaseOrder> =>
    tenantClient
      .post<{ success: boolean; purchaseOrder: PurchaseOrder }>(`${BASE}/${uuid}/approve`, {})
      .then((r) => r.data.purchaseOrder),

  // An approver's veto: rejects the purchase order while it awaits approval (a reason
  // is required) and sends it back to Draft. Rejected with 403 if the caller isn't a
  // configured approver (and isn't a super admin), 409 if it isn't awaiting
  // approval, 400 without a reason. The POST response has no approval overlay, so
  // callers invalidate the record's query to pick up the rejection banner.
  reject: (uuid: string, reason: string): Promise<PurchaseOrder> =>
    tenantClient
      .post<{ success: boolean; purchaseOrder: PurchaseOrder }>(`${BASE}/${uuid}/reject`, { reason })
      .then((r) => r.data.purchaseOrder),

  getAudit: (uuid: string): Promise<AuditEntry[]> =>
    tenantClient
      .get<{ success: boolean; recordId: string; audit: AuditEntry[] }>(`${BASE}/${uuid}/audit`)
      .then((r) => r.data.audit ?? []),

  // Creates a Vendor Bill as a snapshot copy of this received purchase order
  // (backend: purchaseorder_convert.go's ConvertToBill). Requires
  // purchase_order:read on the source (IDOR-guarded) and vendor_bill:create
  // on the target. NOT idempotent — a PO may be billed more than once
  // (installment billing), so every call creates a new bill; `created` is
  // always true.
  convertToBill: (uuid: string): Promise<VendorBill> =>
    tenantClient
      .post<{ success: boolean; vendorBill: VendorBill; created: boolean }>(`${BASE}/${uuid}/convert-to-bill`, {})
      .then((r) => r.data.vendorBill),
};
