import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { inventoryService } from './inventoryService';

const entry = (at: string, field: string) => ({
  action: 'update', field, oldValue: 'a', newValue: 'b', at, byName: 'System',
});

describe('inventoryService.getHistory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the changes from `records`', async () => {
    const records = [entry('2026-12-02T10:00:00', 'name')];
    vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true, records } });

    await expect(inventoryService.getHistory('item-1')).resolves.toEqual(records);
    expect(tenantClient.get).toHaveBeenCalledWith('/tenant/inventory/items/item-1/history');
  });

  it('puts the newest change first and keeps the server\'s order within one second', async () => {
    vi.mocked(tenantClient.get).mockResolvedValue({
      data: {
        success: true,
        records: [
          entry('2026-11-30T09:00:00', 'oldest'),
          entry('2026-12-02T10:00:00', 'first-of-save'),
          entry('2026-12-02T10:00:00', 'second-of-save'),
        ],
      },
    });

    const history = await inventoryService.getHistory('item-1');

    expect(history.map((h) => h.field)).toEqual(['first-of-save', 'second-of-save', 'oldest']);
  });

  it('treats a reply with no records as an empty history', async () => {
    vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true } });

    await expect(inventoryService.getHistory('item-1')).resolves.toEqual([]);
  });
});
