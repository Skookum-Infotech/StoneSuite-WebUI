import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { get: vi.fn(), post: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { documentService } from './documentService';
import { purchaseOrderService } from './purchaseOrderService';

const KEY = 'key-1';
const HEADERS = { headers: { 'Idempotency-Key': KEY } };

describe('email sends carry an Idempotency-Key header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tenantClient.post).mockResolvedValue({ data: { success: true, sendId: 's1', sentTo: [] } });
  });

  it.each([
    ['a document sent to a customer', () => documentService.sendToCustomer('rec-1', KEY), '/tenant/records/rec-1/document/send'],
    ['a purchase order resent to its vendor', () => purchaseOrderService.resendToVendor('po-1', KEY), '/tenant/purchase-orders/po-1/resend'],
  ])('on %s', async (_label, send, url) => {
    await send();

    expect(tenantClient.post).toHaveBeenCalledWith(url, {}, HEADERS);
  });
});
