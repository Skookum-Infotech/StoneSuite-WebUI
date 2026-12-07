import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';

vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: vi.fn() }));
vi.mock('@/hooks/useInventoryLookups', () => ({ useInventoryLookups: () => ({ lookups: undefined }) }));
vi.mock('@/services/inventoryBundleService', () => ({
  inventoryBundleService: { getBundle: vi.fn(), getMembers: vi.fn(), updateBundle: vi.fn(), deleteBundle: vi.fn() },
}));
vi.mock('./components/AddBundleMemberPanel', () => ({ AddBundleMemberPanel: () => null }));

import BundleDetailPage from './BundleDetailPage';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { inventoryBundleService } from '@/services/inventoryBundleService';
import type { Bundle, InventoryUnit } from '@/types/inventory';

const BUNDLE: Bundle = {
  id: 'b-7', code: 'BDL-0007', status: 'open', warehouseId: 3, lot: 'L1', notes: 'Chipped corner',
  vendorId: 12, supplierCode: 'SUP-9', receivedAt: '2026-11-02',
  memberCount: 0, totalArea: 0, createdAt: '', updatedAt: '',
};
const SLAB = { id: 'u-1', serial: 'SL-1', area: 30 } as unknown as InventoryUnit;

function grant(...actions: string[]) {
  vi.mocked(useUserPermissions).mockReturnValue({
    isLoading: false, hasPermission: (_: string, action: string) => actions.includes(action),
  } as unknown as ReturnType<typeof useUserPermissions>);
}

function given(overrides: Partial<Bundle> = {}, members: InventoryUnit[] = []) {
  vi.mocked(inventoryBundleService.getBundle).mockResolvedValue({ ...BUNDLE, ...overrides });
  vi.mocked(inventoryBundleService.getMembers).mockResolvedValue(members);
}

beforeEach(() => {
  vi.clearAllMocks();
  grant('update', 'delete');
  given();
});

async function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/inventory/bundle/b-7']}>
        <Routes>
          <Route path="/inventory/bundle/:id" element={<BundleDetailPage />} />
          <Route path="/inventory/bundle" element={<p>Bundle list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Chipped corner');
}

// The header and sidebar render once each for mobile and desktop, so take the first.
const editButtons = () => screen.queryAllByRole('button', { name: 'Edit bundle' });
const deleteButtons = () => screen.queryAllByRole('button', { name: 'Delete Bundle' });

async function openEdit() {
  await userEvent.click(editButtons()[0]);
  return within(screen.getByRole('dialog', { name: 'Edit Bundle' }));
}

async function openDelete() {
  await waitFor(() => expect(deleteButtons()[0]).toBeEnabled());
  await userEvent.click(deleteButtons()[0]);
  return within(screen.getByRole('dialog', { name: 'Delete bundle?' }));
}

describe('BundleDetailPage edit', () => {
  it('keeps vendor, supplier code and received date when the lot changes', async () => {
    vi.mocked(inventoryBundleService.updateBundle).mockResolvedValue(undefined);
    await renderPage();
    const dialog = await openEdit();

    await userEvent.clear(dialog.getByLabelText('Lot'));
    await userEvent.type(dialog.getByLabelText('Lot'), 'L2');
    await userEvent.click(dialog.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(inventoryBundleService.updateBundle).toHaveBeenCalledWith('b-7', {
      code: 'BDL-0007', blockId: '', lot: 'L2', notes: 'Chipped corner', warehouseId: 3,
      vendorId: 12, supplierCode: 'SUP-9', receivedAt: '2026-11-02',
    }));
  });

  it('disables the code and says why while slabs are attached', async () => {
    given({}, [SLAB]);
    await renderPage();
    await screen.findByText('SL-1');
    const dialog = await openEdit();

    expect(dialog.getByLabelText('Bundle code')).toBeDisabled();
    expect(dialog.getByText(/printed on each slab's record/)).toBeInTheDocument();
  });

  it('lets the code be edited on an empty open bundle', async () => {
    await renderPage();
    const dialog = await openEdit();

    await waitFor(() => expect(dialog.getByLabelText('Bundle code')).toBeEnabled());
  });
});

describe('BundleDetailPage delete', () => {
  it('returns to the list after deleting an empty bundle', async () => {
    vi.mocked(inventoryBundleService.deleteBundle).mockResolvedValue(undefined);
    await renderPage();
    const dialog = await openDelete();

    await userEvent.click(dialog.getByRole('button', { name: 'Delete Bundle' }));

    expect(await screen.findByText('Bundle list')).toBeInTheDocument();
    expect(inventoryBundleService.deleteBundle).toHaveBeenCalledWith('b-7');
  });

  it("shows the server's message and stays put when a delete is refused", async () => {
    const message = 'This bundle still holds units. Break it first.';
    vi.mocked(inventoryBundleService.deleteBundle).mockRejectedValue(
      new AxiosError('Bad Request', undefined, undefined, undefined, { data: { message } } as AxiosResponse),
    );
    await renderPage();
    const dialog = await openDelete();

    await userEvent.click(dialog.getByRole('button', { name: 'Delete Bundle' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('Bundle list')).not.toBeInTheDocument();
  });
});

describe('BundleDetailPage rules', () => {
  it('blocks delete on an open bundle with slabs', async () => {
    given({}, [SLAB]);
    await renderPage();

    expect((await screen.findAllByText('Remove its slabs before deleting it.')).length).toBeGreaterThan(0);
    expect(deleteButtons()[0]).toBeDisabled();
  });

  it('allows edit but not delete on a sealed bundle', async () => {
    given({ status: 'sealed' }, [SLAB]);
    await renderPage();

    expect(editButtons().length).toBeGreaterThan(0);
    expect(deleteButtons()[0]).toBeDisabled();
  });

  it('allows delete but not edit on a broken bundle', async () => {
    given({ status: 'broken' });
    await renderPage();

    expect(editButtons()).toHaveLength(0);
    expect(screen.getByText(/broken and read-only/)).toBeInTheDocument();
    expect(deleteButtons()[0]).toBeEnabled();
  });

  it.each([
    ['update', true, false],
    ['delete', false, true],
    ['read', false, false],
  ])('with only %s permission shows edit = %s, delete = %s', async (action, edit, del) => {
    grant(action);
    await renderPage();

    expect(editButtons().length > 0).toBe(edit);
    expect(deleteButtons().length > 0).toBe(del);
  });
});
