import type { WorkflowBlock } from '@/types/workflow';
import { tenantClient } from '@/api/tenantClient';
import type { ApprovalRejection } from '@/types/tenant';
import type { AuditEntry } from '@/services/crmService';
import type {
  Quote,
  QuoteCreatePayload,
  QuoteUpdatePayload,
  QuoteSearchRequest,
  QuotePage,
} from '@/types/quote';
import type { SalesOrder, StockShortage } from '@/types/salesOrder';
import { idempotencyConfig } from '@/api/idempotency';

// Quote API wrapper. Talks to the dedicated relational module under
// `/api/tenant/quotes*` (NOT the generic `/api/tenant/crm/*` JSONB router).
// Every call carries the tenant Bearer JWT via `tenantClient`; the server
// enforces tenancy, RBAC (`quote:*`), scope, and IDOR.
const BASE = '/tenant/quotes';

export const quoteService = {
  // Full filter + sort + global search + keyset pagination. Cursors are
  // opaque — pass back what the server returned, never construct one.
  searchQuotes: (req: QuoteSearchRequest): Promise<QuotePage> =>
    tenantClient
      .post<{
        success: boolean; scope: string; records: QuotePage['records'];
        nextCursor: string; hasMore: boolean;
      }>(`${BASE}/search`, req)
      .then((r) => ({
        records: r.data.records ?? [],
        nextCursor: r.data.nextCursor ?? '',
        hasMore: Boolean(r.data.hasMore),
        scope: r.data.scope ?? '',
      })),

  getQuote: (uuid: string): Promise<Quote> =>
    tenantClient
      .get<{
        success: boolean; workflow?: WorkflowBlock; quote: Quote;
        approval?: {
          gated?: boolean; approvers?: Quote['approvers']; requiredApprovals?: number; approvedCount?: number;
          canApprove?: boolean; isOverride?: boolean; callerAlreadyApproved?: boolean; canReject?: boolean; rejection?: ApprovalRejection;
        };
      }>(`${BASE}/${uuid}`)
      .then((r) => {
        const a = r.data.approval;
        return {
          ...r.data.quote,
          workflow: r.data.workflow ?? r.data.quote.workflow,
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

  createQuote: (payload: QuoteCreatePayload, idempotencyKey?: string): Promise<Quote> =>
    tenantClient
      .post<{ success: boolean; quote: Quote }>(BASE, payload, idempotencyConfig(idempotencyKey))
      .then((r) => r.data.quote),

  updateQuote: (uuid: string, payload: QuoteUpdatePayload): Promise<Quote> =>
    tenantClient
      .patch<{ success: boolean; quote: Quote }>(`${BASE}/${uuid}`, payload)
      .then((r) => r.data.quote),

  deleteQuote: (uuid: string): Promise<void> =>
    tenantClient.delete(`${BASE}/${uuid}`).then(() => undefined),

  // Status change validated against the server-side transition map; a denied
  // move returns 409 (surface as a blocked-transition message, not a failure).
  transition: (uuid: string, toStatusCode: string): Promise<Quote> =>
    tenantClient
      .post<{ success: boolean; quote: Quote }>(
        `${BASE}/${uuid}/transition`,
        { toStatusCode },
      )
      .then((r) => r.data.quote),

  // Records this user's approval sign-off on the quote's current status
  // (typically while statusCode === 'PAPV'). Rejected with 409/403 server-side
  // if the status has no approvers configured, or the caller isn't one.
  approve: (uuid: string): Promise<Quote> =>
    tenantClient
      .post<{ success: boolean; quote: Quote }>(`${BASE}/${uuid}/approve`, {})
      .then((r) => r.data.quote),

  // An approver's veto: rejects the quote while it awaits approval (a reason
  // is required) and sends it back to Draft. Rejected with 403 if the caller isn't a
  // configured approver (and isn't a super admin), 409 if it isn't awaiting
  // approval, 400 without a reason. The POST response has no approval overlay, so
  // callers invalidate the record's query to pick up the rejection banner.
  reject: (uuid: string, reason: string): Promise<Quote> =>
    tenantClient
      .post<{ success: boolean; quote: Quote }>(`${BASE}/${uuid}/reject`, { reason })
      .then((r) => r.data.quote),

  getAudit: (uuid: string): Promise<AuditEntry[]> =>
    tenantClient
      .get<{ success: boolean; recordId: string; audit: AuditEntry[] }>(`${BASE}/${uuid}/audit`)
      .then((r) => r.data.audit ?? []),

  // Snapshot-copies this quote into a new Sales Order (idempotent — replaying
  // against an already-converted quote returns the existing Sales Order with
  // created: false rather than erroring).
  // Short stock never stops the conversion: the order is created and
  // stockShortages lists what inventory cannot cover yet (empty when none).
  convertToSalesOrder: (uuid: string): Promise<{ salesOrder: SalesOrder; created: boolean; stockShortages: StockShortage[] }> =>
    tenantClient
      .post<{ success: boolean; salesOrder: SalesOrder; created: boolean; stockShortages?: StockShortage[] | null }>(`${BASE}/${uuid}/convert`, {})
      .then((r) => ({ salesOrder: r.data.salesOrder, created: r.data.created, stockShortages: r.data.stockShortages ?? [] })),
};
