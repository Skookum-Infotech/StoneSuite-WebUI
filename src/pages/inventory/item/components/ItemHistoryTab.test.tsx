import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/services/inventoryService', () => ({ inventoryService: { getHistory: vi.fn() } }));

import { inventoryService } from '@/services/inventoryService';
import { ItemHistoryTab } from './ItemHistoryTab';
import type { InventoryItemHistoryEntry } from '@/types/inventory';

const getHistory = vi.mocked(inventoryService.getHistory);

const entry = (over: Partial<InventoryItemHistoryEntry>): InventoryItemHistoryEntry => ({
  action: 'update', field: 'unitPrice', oldValue: '40.00', newValue: '45.50',
  at: '2026-11-02T09:15:00', byName: 'Maria Lopez', ...over,
});

function renderTab() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ItemHistoryTab itemId="item-1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('ItemHistoryTab', () => {
  it('shows each change with its field, old value, new value and author, in server order', async () => {
    getHistory.mockResolvedValue([
      entry({}),
      entry({ field: 'trackStock', oldValue: 'true', newValue: 'false' }),
      entry({ action: 'create', field: '', oldValue: '', newValue: 'SKU-1', byName: 'System' }),
    ]);
    renderTab();

    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Updated · Selling Unit Price');
    expect(rows[0]).toHaveTextContent('from $40.00→ to $45.50');
    expect(rows[0]).toHaveTextContent('Maria Lopez');
    expect(rows[1]).toHaveTextContent('from Yes→ to No');
    expect(rows[2]).toHaveTextContent('Item created');
    expect(rows[2]).not.toHaveTextContent('→');
  });

  it('says there is no history when the item has none', async () => {
    getHistory.mockResolvedValue([]);
    renderTab();

    expect(await screen.findByText('No history recorded yet.')).toBeInTheDocument();
  });

  it('shows the error, not the empty message, when the request fails', async () => {
    getHistory.mockRejectedValue(new Error('boom'));
    renderTab();

    expect(await screen.findByText(/boom|Failed to load history\./)).toBeInTheDocument();
    expect(screen.queryByText('No history recorded yet.')).not.toBeInTheDocument();
  });
});
