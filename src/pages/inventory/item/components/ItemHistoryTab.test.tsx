import type * as TenantClient from '@/api/tenantClient';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';

vi.mock('@/api/tenantClient', async (importOriginal) => ({
  ...(await importOriginal<typeof TenantClient>()),
  tenantClient: { get: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { ItemHistoryTab } from './ItemHistoryTab';

function renderTab() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ItemHistoryTab itemId="item-1" />
    </QueryClientProvider>,
  );
}

describe('ItemHistoryTab', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows each change\'s field, previous value and new value', async () => {
    vi.mocked(tenantClient.get).mockResolvedValue({
      data: {
        success: true,
        records: [
          { action: 'update', field: 'unitPrice', oldValue: '10.00', newValue: '12.50', at: '2026-12-02T10:00:00', byName: 'Asha Rao', byId: 4 },
          { action: 'create', field: '', oldValue: '', newValue: 'GRN-01', at: '2026-11-30T09:00:00', byName: 'System' },
        ],
      },
    });
    renderTab();

    const rows = await screen.findAllByRole('listitem');

    expect(rows[0]).toHaveTextContent('Selling Unit Price');
    expect(rows[0]).toHaveTextContent('Previous: 10.00');
    expect(rows[0]).toHaveTextContent('New: 12.50');
    expect(rows[0]).toHaveTextContent('Asha Rao');
    expect(rows[1]).toHaveTextContent('Item created');
    expect(rows[1]).toHaveTextContent('GRN-01');
  });

  it('says so when the request fails instead of claiming there is no history', async () => {
    vi.mocked(tenantClient.get).mockRejectedValue(new AxiosError('Request failed', undefined, undefined, undefined, {
      status: 500, data: { success: false, message: 'Failed to load item history.' },
    } as AxiosResponse));
    renderTab();

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load item history.');
    expect(screen.queryByText('No history recorded yet.')).not.toBeInTheDocument();
  });

  it('reports an item with no changes as empty', async () => {
    vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true, records: [] } });
    renderTab();

    expect(await screen.findByText('No history recorded yet.')).toBeInTheDocument();
  });
});
