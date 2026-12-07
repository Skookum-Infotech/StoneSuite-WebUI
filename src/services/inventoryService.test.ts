import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { inventoryService } from './inventoryService';

describe('inventoryService.getHistory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the entries the server sends under `records`', async () => {
    const records = [{
      action: 'update', field: 'unitPrice', oldValue: '40.00', newValue: '45.50',
      at: '2026-11-02T09:15:00', byName: 'Maria Lopez', byId: 7,
    }];
    vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true, records } });

    const history = await inventoryService.getHistory('item-1');

    expect(tenantClient.get).toHaveBeenCalledWith('/tenant/inventory/items/item-1/history');
    expect(history).toEqual(records);
  });

  it('reads a response with no entries as an empty list', async () => {
    vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true } });

    await expect(inventoryService.getHistory('item-1')).resolves.toEqual([]);
  });
});
