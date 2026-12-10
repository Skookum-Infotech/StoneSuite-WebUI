import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PayLinkSetting } from '@/types/payLink';
import { PaymentLinkPanel } from './PaymentLinkPanel';

const { get, set } = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@/services/payLinkSettingService', () => ({ payLinkSettingService: { get, set } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const both: PayLinkSetting = { choice: 'both', connected: ['stripe', 'square'] };

function renderPanel(canConfigure = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PaymentLinkPanel canConfigure={canConfigure} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const radio = (label: string) => screen.findByRole('radio', { name: `Invoice payment links from ${label}` });

describe('PaymentLinkPanel', () => {
  beforeEach(() => {
    get.mockReset();
    set.mockReset();
  });

  it('offers Stripe and Square, Stripe only, Square only and no online payment', async () => {
    get.mockResolvedValue(both);
    renderPanel();
    expect(await radio('Stripe and Square')).toBeChecked();
    expect(await radio('Stripe only')).toBeEnabled();
    expect(await radio('Square only')).toBeEnabled();
    expect(await radio('No online payment')).toBeEnabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('saves the picked choice', async () => {
    get.mockResolvedValue(both);
    set.mockResolvedValue({ ...both, choice: 'square' });
    renderPanel();
    await userEvent.click(await radio('Square only'));
    await waitFor(() => expect(set).toHaveBeenCalledWith('square'));
    expect(await radio('Square only')).toBeChecked();
  });

  it('warns when the chosen provider is not connected', async () => {
    get.mockResolvedValue({ choice: 'square', connected: ['stripe'] });
    renderPanel();
    expect(await screen.findByText("Square isn't connected, so invoices get no payment button.")).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('says which half is missing when only one of both is connected', async () => {
    get.mockResolvedValue({ choice: 'both', connected: ['stripe'] });
    renderPanel();
    expect(await screen.findByText("Square isn't connected, so invoices get a Stripe link only.")).toBeInTheDocument();
  });

  it('does not warn when online payment is switched off', async () => {
    get.mockResolvedValue({ choice: 'none', connected: [] });
    renderPanel();
    expect(await radio('No online payment')).toBeChecked();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('is read-only without Integration Configure access', async () => {
    get.mockResolvedValue(both);
    renderPanel(false);
    expect(await radio('Stripe only')).toBeDisabled();
  });

  it('says so when the setting cannot load', async () => {
    get.mockRejectedValue(new Error('boom'));
    renderPanel();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
