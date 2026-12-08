import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { inventoryTransferService } from './inventoryTransferService';
import type { TransferInput } from '@/types/inventory';

const INPUT: TransferInput = { fromWarehouseId: 7, toWarehouseId: 8, date: '2026-12-01', lines: [] };

describe('inventoryTransferService.update', () => {
  beforeEach(() => vi.clearAllMocks());

  // The PATCH answers with a message only, never the saved document.
  it('resolves on the server\'s message-only reply', async () => {
    vi.mocked(tenantClient.patch).mockResolvedValue({ data: { success: true, message: 'Transfer updated.' } });

    await expect(inventoryTransferService.update('trf-1', INPUT)).resolves.toBeUndefined();
    expect(tenantClient.patch).toHaveBeenCalledWith('/tenant/inventory/transfers/trf-1', INPUT);
  });

  it('passes a rejected edit through to the caller', async () => {
    const refused = new Error('This transfer can no longer be edited.');
    vi.mocked(tenantClient.patch).mockRejectedValue(refused);

    await expect(inventoryTransferService.update('trf-1', INPUT)).rejects.toBe(refused);
  });
});
