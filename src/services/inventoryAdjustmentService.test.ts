import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { inventoryAdjustmentService } from './inventoryAdjustmentService';
import type { AdjustmentInput } from '@/types/inventory';

const INPUT: AdjustmentInput = { warehouseId: 7, date: '2026-12-01', lines: [] };

describe('inventoryAdjustmentService.update', () => {
  beforeEach(() => vi.clearAllMocks());

  // The PATCH answers with a message only, never the saved document.
  it('resolves on the server\'s message-only reply', async () => {
    vi.mocked(tenantClient.patch).mockResolvedValue({ data: { success: true, message: 'Adjustment updated.' } });

    await expect(inventoryAdjustmentService.update('adj-1', INPUT)).resolves.toBeUndefined();
    expect(tenantClient.patch).toHaveBeenCalledWith('/tenant/inventory/adjustments/adj-1', INPUT);
  });

  it('passes a rejected edit through to the caller', async () => {
    const refused = new Error('This adjustment can no longer be edited.');
    vi.mocked(tenantClient.patch).mockRejectedValue(refused);

    await expect(inventoryAdjustmentService.update('adj-1', INPUT)).rejects.toBe(refused);
  });
});
