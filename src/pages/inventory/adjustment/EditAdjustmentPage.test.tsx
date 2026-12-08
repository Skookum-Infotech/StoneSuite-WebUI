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
import EditAdjustmentPage from './EditAdjustmentPage';

const LOOKUPS = vi.hoisted(() => ({
  warehouses: [{ id: 'loc-1', warehouseId: 7, name: 'Main Yard' }],
  reasons: [],
}));

const ADJUSTMENT = {
  id: 'adj-1', number: 'IADJ-000001', statusCode: 'DRFT', statusName: 'Draft',
  warehouseId: 7, warehouseName: 'Main Yard', date: '2026-12-01',
  notes: 'Recount', internalNotes: 'Check with the yard lead', ownerId: 42,
  lines: [{ id: 'l-1', lineNumber: 1, inventoryItemId: 'item-1', inventoryItemName: 'Granite', reasonId: 3, qtyDelta: 2 }],
};

function renderPage() {
  vi.mocked(tenantClient.get).mockResolvedValue({ data: { success: true, adjustment: ADJUSTMENT, nextStatuses: [] } });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <DataMemoryRouter initialEntries={['/inventory/adjustment/adj-1/edit']}>
        <Routes>
          <Route path="/inventory/adjustment/:id/edit" element={<EditAdjustmentPage />} />
          <Route path="/inventory/adjustment/:id" element={<p>detail page</p>} />
        </Routes>
      </DataMemoryRouter>
    </QueryClientProvider>,
  );
}

async function save() {
  const user = userEvent.setup();
  await user.click((await screen.findAllByRole('button', { name: 'Save Changes' }))[0]);
}

describe('EditAdjustmentPage save', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn(); // not implemented by jsdom
  });

  it('goes to the detail page, keeping the internal notes and owner', async () => {
    vi.mocked(tenantClient.patch).mockResolvedValue({ data: { success: true, message: 'Adjustment updated.' } });
    renderPage();

    await save();

    expect(await screen.findByText('detail page')).toBeInTheDocument();
    expect(vi.mocked(tenantClient.patch).mock.calls[0][1]).toMatchObject({
      internalNotes: 'Check with the yard lead', ownerId: 42, notes: 'Recount',
    });
  });

  it('stays put and shows why the server refused the edit', async () => {
    vi.mocked(tenantClient.patch).mockRejectedValue(new AxiosError('Request failed', undefined, undefined, undefined, {
      status: 409, data: { success: false, message: 'This adjustment can no longer be edited.' },
    } as AxiosResponse));
    renderPage();

    await save();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This adjustment can no longer be edited.'));
    expect(screen.queryByText('detail page')).not.toBeInTheDocument();
  });
});
