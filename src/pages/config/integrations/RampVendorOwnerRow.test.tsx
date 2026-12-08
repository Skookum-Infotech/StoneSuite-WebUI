import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RampStatus } from '@/types/ramp';
import { RampVendorOwnerRow } from './RampVendorOwnerRow';

const { vendorOwners, setVendorOwner, toastSuccess, toastError } = vi.hoisted(() => ({
  vendorOwners: vi.fn(),
  setVendorOwner: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/rampService', () => ({ rampService: { vendorOwners, setVendorOwner } }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

const STATUS: RampStatus = { configured: true, connected: true, environment: 'sandbox', autoSync: true };

function renderRow(status: RampStatus = STATUS, canConfigure = true) {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <RampVendorOwnerRow status={status} canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

describe('RampVendorOwnerRow', () => {
  beforeEach(() => {
    [vendorOwners, setVendorOwner, toastSuccess, toastError].forEach((m) => m.mockReset());
    vendorOwners.mockResolvedValue([{ id: 'u1', name: 'Ann Lee', email: 'ann@example.test' }]);
  });

  it('saves the person picked', async () => {
    setVendorOwner.mockResolvedValue({ ...STATUS, vendorOwnerId: 'u1', vendorOwnerName: 'Ann Lee' });
    renderRow();
    const picker = screen.getByRole('combobox', { name: 'Vendor owner' });
    await waitFor(() => expect(picker).toBeEnabled());
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole('option', { name: /Ann Lee/ }));
    expect(setVendorOwner).toHaveBeenCalledWith('u1');
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Ann Lee will own new Ramp vendors.'));
  });

  it('shows why the users cannot be listed instead of a picker', async () => {
    vendorOwners.mockImplementation(async () => {
      throw new Error('add users:read');
    });
    renderRow();
    expect(await screen.findByRole('alert')).toHaveTextContent('add users:read');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('only names the owner for someone who cannot configure', () => {
    renderRow({ ...STATUS, vendorOwnerId: 'u1', vendorOwnerName: 'Ann Lee' }, false);
    expect(screen.getByText('Ann Lee')).toBeInTheDocument();
    expect(vendorOwners).not.toHaveBeenCalled();
  });
});
