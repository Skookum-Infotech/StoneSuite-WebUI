import type * as TenantClient from '@/api/tenantClient';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';
import { DataMemoryRouter } from '@/test/DataMemoryRouter';

// Only the HTTP client is faked, so the real service handles the real reply.
vi.mock('@/api/tenantClient', async (importOriginal) => ({
  ...(await importOriginal<typeof TenantClient>()),
  tenantClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('@/hooks/useInventoryLookups', () => ({
  useInventoryLookups: () => ({ lookups: LOOKUPS, isLoading: false, error: null }),
}));

import { tenantClient } from '@/api/tenantClient';
import EditTransferPage from './EditTransferPage';

const LOOKUPS = vi.hoisted(() => ({
  warehouses: [
    { id: 'loc-1', warehouseId: 7, name: 'Main Yard' },
    { id: 'loc-2', warehouseId: 8, name: 'Showroom' },
  ],
  reasons: [],
}));

const TRANSFER = {
  id: 'trf-1', number: 'ITRF-000001', statusCode: 'DRFT', statusName: 'Draft',
  fromWarehouseId: 7, fromWarehouseName: 'Main Yard', toWarehouseId: 8, toWarehouseName: 'Showroom', date: '2026-12-01',
  notes: 'Recount', internalNotes: 'Check with the yard lead', ownerId: 42,
  lines: [{ id: 'l-1', lineNumber: 1, inventoryItemId: 'item-1', inventoryItemName: 'Granite', qty: 2 }],
};

function renderPage() {
  vi.mocked(tenantClient.get).mockImplementation((url: string) => Promise.resolve({
    data: url === '/tenant/inventory/transfers/trf-1'
      ? { success: true, transfer: TRANSFER, nextStatuses: [] }
      : { success: true, records: [] },
  }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <DataMemoryRouter initialEntries={['/inventory/transfer/trf-1/edit']}>
        <Routes>
          <Route path="/inventory/transfer/:id/edit" element={<EditTransferPage />} />
          <Route path="/inventory/transfer/:id" element={<p>detail page</p>} />
        </Routes>
      </DataMemoryRouter>
    </QueryClientProvider>,
  );
}

async function save() {
  const user = userEvent.setup();
  await user.click((await screen.findAllByRole('button', { name: 'Save Changes' }))[0]);
}

describe('EditTransferPage save', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn(); // not implemented by jsdom
  });

  it('goes to the detail page, keeping the internal notes and owner', async () => {
    vi.mocked(tenantClient.patch).mockResolvedValue({ data: { success: true, message: 'Transfer updated.' } });
    renderPage();

    await save();

    expect(await screen.findByText('detail page')).toBeInTheDocument();
    expect(vi.mocked(tenantClient.patch).mock.calls[0][1]).toMatchObject({
      internalNotes: 'Check with the yard lead', ownerId: 42, notes: 'Recount',
    });
  });

  it('stays put and shows why the server refused the edit', async () => {
    vi.mocked(tenantClient.patch).mockRejectedValue(new AxiosError('Request failed', undefined, undefined, undefined, {
      status: 409, data: { success: false, message: 'This transfer can no longer be edited.' },
    } as AxiosResponse));
    renderPage();

    await save();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This transfer can no longer be edited.'));
    expect(screen.queryByText('detail page')).not.toBeInTheDocument();
  });
});
