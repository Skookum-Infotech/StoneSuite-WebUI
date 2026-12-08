import type { WorkflowBlock } from '@/types/workflow';
import { tenantClient } from '@/api/tenantClient';
import type { ApprovalRejection } from '@/types/tenant';
import { isPortalSession } from '@/store/useAuthStore';
import type { AuditEntry } from '@/services/crmService';
import type {
  Refund,
  RefundCreatePayload,
  RefundUpdatePayload,
  RefundSearchRequest,
  RefundPage,
} from '@/types/refund';
import { idempotencyConfig } from '@/api/idempotency';

// Refund API wrapper. Talks to the dedicated relational module under
// `/api/tenant/refunds*` (NOT the generic `/api/tenant/crm/*` JSONB router).
// Every call carries the tenant Bearer JWT via `tenantClient`; the server
// enforces tenancy, RBAC (`refund:*`), scope, and IDOR.
const BASE = '/tenant/refunds';
// A customer-portal session (see useAuthStore's `kind`) reads through
// /api/portal/refunds* instead — same List/Detail pages, different
// endpoint. Only search/get exist there: create/update/delete/transition/
// approve are staff-only, and the backend's RequireAuth confines a portal
// token to /api/portal/* regardless, so there is nothing to branch below.
const PORTAL_BASE = '/portal/refunds';

export const refundService = {
  // Full filter + sort + global search + keyset pagination. Cursors are
  // opaque — pass back what the server returned, never construct one.
  searchRefunds: (req: RefundSearchRequest): Promise<RefundPage> =>
    tenantClient
      .post<{
        success: boolean; scope?: string; records: RefundPage['records'];
        nextCursor: string; hasMore: boolean;
      }>(`${isPortalSession() ? PORTAL_BASE : BASE}/search`, req)
      .then((r) => ({
        records: r.data.records ?? [],
        nextCursor: r.data.nextCursor ?? '',
        hasMore: Boolean(r.data.hasMore),
        scope: r.data.scope ?? '',
      })),

  getRefund: (uuid: string): Promise<Refund> => {
    if (isPortalSession()) {
      // /api/portal/refunds/{uuid} has no approval sub-object — a customer
      // never sees the internal approval workflow, only the finalized
      // document (see portal/visibility.go).
      return tenantClient
        .get<{ success: boolean; record: Refund }>(`${PORTAL_BASE}/${uuid}`)
        .then((r) => ({
          ...r.data.record,
          gated: false, approvers: [], requiredApprovals: 0, approvedCount: 0,
          canApprove: false, isOverride: false, callerAlreadyApproved: false,
        }));
    }
    return tenantClient
      .get<{
        success: boolean; workflow?: WorkflowBlock; refund: Refund; approval?: {
          gated?: boolean; approvers?: Refund['approvers']; requiredApprovals?: number; approvedCount?: number;
          canApprove?: boolean; isOverride?: boolean; callerAlreadyApproved?: boolean; canReject?: boolean; rejection?: ApprovalRejection;
        };
      }>(`${BASE}/${uuid}`)
      .then((r) => {
        const a = r.data.approval;
        return {
          ...r.data.refund,
          workflow: r.data.workflow ?? r.data.refund.workflow,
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
      });
  },

  // Records this caller's sign-off on the refund's current gated status
  // (PEND, AD-8). Rejected with 409 if the status has no approvers
  // configured, or 403 if the caller isn't a configured approver (and isn't
  // a super admin override) -- also requires refund:approve RBAC permission
  // (see refundForm.ts's transitionPermission).
  approve: (uuid: string): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(`${BASE}/${uuid}/approve`, {})
      .then((r) => r.data.refund),

  // An approver's veto: rejects the refund while it awaits approval (a reason
  // is required) and flags it rejected in place until it is edited. Rejected with 403 if the caller isn't a
  // configured approver (and isn't a super admin), 409 if it isn't awaiting
  // approval, 400 without a reason. The POST response has no approval overlay, so
  // callers invalidate the record's query to pick up the rejection banner.
  reject: (uuid: string, reason: string): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(`${BASE}/${uuid}/reject`, { reason })
      .then((r) => r.data.refund),

  createRefund: (payload: RefundCreatePayload, idempotencyKey?: string): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(BASE, payload, idempotencyConfig(idempotencyKey))
      .then((r) => r.data.refund),

  updateRefund: (uuid: string, payload: RefundUpdatePayload): Promise<Refund> =>
    tenantClient
      .patch<{ success: boolean; refund: Refund }>(`${BASE}/${uuid}`, payload)
      .then((r) => r.data.refund),

  deleteRefund: (uuid: string): Promise<void> =>
    tenantClient.delete(`${BASE}/${uuid}`).then(() => undefined),

  // Status change validated against the server-side transition map; a denied
  // move returns 409 (surface as a blocked-transition message, not a failure).
  // The PEND->APPV move is gated on `refund:approve` server-side, every other
  // move on `refund:transition` (spec AD-4) — see REFUND_TRANSITION_PERMISSION
  // in lib/refundForm.ts for the client-side mirror of that split.
  transition: (uuid: string, toStatusCode: string): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(
        `${BASE}/${uuid}/transition`,
        { toStatusCode },
      )
      .then((r) => r.data.refund),

  // Draws part of the refund's unapplied balance from exactly one source —
  // a payment's overpayment or a credit memo's unapplied credit (spec AD-2's
  // XOR). Rejected (400) if amount exceeds min(refund.unappliedAmount,
  // source.available); never silently clamped (AD-6). Also 409 unless the
  // refund is APPV — approving is what authorizes money to leave (AD-5).
  //
  // Callers pass exactly one of paymentUuid/creditMemoUuid; sending both or
  // neither is a 400 (controllers/refund_transition.go's XOR check).
  apply: (
    uuid: string,
    source: { paymentUuid: string } | { creditMemoUuid: string },
    amount: number,
  ): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(
        `${BASE}/${uuid}/apply`,
        { ...source, amount },
      )
      .then((r) => r.data.refund),

  unapply: (
    uuid: string,
    source: { paymentUuid: string } | { creditMemoUuid: string },
  ): Promise<Refund> =>
    tenantClient
      .post<{ success: boolean; refund: Refund }>(
        `${BASE}/${uuid}/unapply`,
        source,
      )
      .then((r) => r.data.refund),

  getAudit: (uuid: string): Promise<AuditEntry[]> =>
    tenantClient
      .get<{ success: boolean; recordId: string; audit: AuditEntry[] }>(`${BASE}/${uuid}/audit`)
      .then((r) => r.data.audit ?? []),
};
