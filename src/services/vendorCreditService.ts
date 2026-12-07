import { tenantClient } from '@/api/tenantClient';
import { idempotencyConfig } from '@/api/idempotency';
import type { ApprovalRejection } from '@/types/tenant';
import type { AuditEntry } from '@/services/crmService';
import type {
  VendorCredit,
  CreateVendorCreditPayload,
  UpdateVendorCreditPayload,
  VendorCreditSearchRequest,
  VendorCreditPage,
} from '@/types/vendorCredit';
import { idempotencyConfig } from '@/api/idempotency';

// Vendor Credit API wrapper. Talks to the dedicated relational module under
// `/api/tenant/vendor-credits*` (NOT the generic `/api/tenant/crm/*` JSONB
// router) — the accounts-payable mirror of creditMemoService.ts. Every call
// carries the tenant Bearer JWT via `tenantClient`; the server enforces
// tenancy, RBAC (`vendor_credit:*`), scope, and IDOR.
const BASE = '/tenant/vendor-credits';

export const vendorCreditService = {
  // Full filter + sort + global search + keyset pagination. Cursors are
  // opaque — pass back what the server returned, never construct one.
  searchVendorCredits: (req: VendorCreditSearchRequest): Promise<VendorCreditPage> =>
    tenantClient
      .post<{
        success: boolean; scope: string; records: VendorCreditPage['records'];
        nextCursor: string; hasMore: boolean;
      }>(`${BASE}/search`, req)
      .then((r) => ({
        records: r.data.records ?? [],
        nextCursor: r.data.nextCursor ?? '',
        hasMore: Boolean(r.data.hasMore),
        scope: r.data.scope ?? '',
      })),

  getVendorCredit: (uuid: string): Promise<VendorCredit> =>
    tenantClient
      .get<{
        success: boolean; vendorCredit: VendorCredit; approval?: {
          gated?: boolean; approvers?: VendorCredit['approvers']; requiredApprovals?: number; approvedCount?: number;
          canApprove?: boolean; isOverride?: boolean; callerAlreadyApproved?: boolean; canReject?: boolean; rejection?: ApprovalRejection;
        };
      }>(`${BASE}/${uuid}`)
      .then((r) => {
        const a = r.data.approval;
        return {
          ...r.data.vendorCredit,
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

  createVendorCredit: (payload: CreateVendorCreditPayload, idempotencyKey?: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(BASE, payload, idempotencyConfig(idempotencyKey))
      .then((r) => r.data.vendorCredit),

  // DRFT-only server-side (backend §8, stricter than Vendor Payment's DRFT/PAPV
  // window) — a 400 elsewhere surfaces as a normal save error. Unlike Vendor
  // Payment, `amount` IS accepted here; the vendor is still immutable.
  updateVendorCredit: (uuid: string, payload: UpdateVendorCreditPayload): Promise<VendorCredit> =>
    tenantClient
      .patch<{ success: boolean; vendorCredit: VendorCredit }>(`${BASE}/${uuid}`, payload)
      .then((r) => r.data.vendorCredit),

  // Records this caller's sign-off on the vendor credit's current gate
  // (DRFT, AD-8). Rejected with 409 if the status has no approvers
  // configured, or 403 if the caller isn't a configured approver (and isn't
  // a super admin override) -- also requires vendor_credit:approve RBAC
  // permission (see vendorCreditForm.ts's transitionPermission).
  approve: (uuid: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(`${BASE}/${uuid}/approve`, {})
      .then((r) => r.data.vendorCredit),

  // An approver's veto: rejects the vendor credit while it awaits approval (a reason
  // is required) and flags it rejected in place until it is edited. Rejected with 403 if the caller isn't a
  // configured approver (and isn't a super admin), 409 if it isn't awaiting
  // approval, 400 without a reason. The POST response has no approval overlay, so
  // callers invalidate the record's query to pick up the rejection banner.
  reject: (uuid: string, reason: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(`${BASE}/${uuid}/reject`, { reason })
      .then((r) => r.data.vendorCredit),

  // Blocked (409) while any live application references the credit — reverse
  // it first.
  deleteVendorCredit: (uuid: string): Promise<void> =>
    tenantClient.delete(`${BASE}/${uuid}`).then(() => undefined),

  // Status change validated against the server-side transition map; a denied
  // move returns 409 (surface as a blocked-transition message, not a failure).
  // DRFT->APPV requires `vendor_credit:approve`; every other move requires
  // `vendor_credit:transition` (backend AD-2) — both cross this one endpoint,
  // unlike Vendor Payment's separate PAPV->APPV `/approve` sign-off.
  transition: (uuid: string, toStatusCode: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(
        `${BASE}/${uuid}/transition`,
        { toStatusCode },
      )
      .then((r) => r.data.vendorCredit),

  // Allocates part of the credit's unapplied balance to a vendor bill.
  // Rejected (400) if the amount exceeds min(unappliedAmount, bill.balanceDue),
  // if the bill belongs to another vendor, or if the credit/bill aren't in an
  // appliable/payable status; never silently clamped. Requires
  // `vendor_bill:update` on the target bill in addition to
  // `vendor_credit:update` (backend §6).
  apply: (uuid: string, vendorBillUuid: string, amount: number, idempotencyKey: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(
        `${BASE}/${uuid}/apply`,
        { vendorBillUuid, amount },
        idempotencyConfig(idempotencyKey),
      )
      .then((r) => r.data.vendorCredit),

  // Reverses the live application against one bill, restoring both rollups.
  // No status gate on either side — a reversal must always be possible
  // (backend AD-4).
  reverse: (uuid: string, vendorBillUuid: string): Promise<VendorCredit> =>
    tenantClient
      .post<{ success: boolean; vendorCredit: VendorCredit }>(
        `${BASE}/${uuid}/reverse`,
        { vendorBillUuid },
      )
      .then((r) => r.data.vendorCredit),

  getAudit: (uuid: string): Promise<AuditEntry[]> =>
    tenantClient
      .get<{ success: boolean; recordId: string; audit: AuditEntry[] }>(`${BASE}/${uuid}/audit`)
      .then((r) => r.data.audit ?? []),
};
