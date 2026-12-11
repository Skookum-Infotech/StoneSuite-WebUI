import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SquarePage from './SquarePage';
import { squareService } from '@/services/squareService';
import type { SquareStatus } from '@/types/square';

vi.mock('@/services/squareService', () => ({
  squareService: {
    getStatus: vi.fn(), connect: vi.fn(), check: vi.fn(), disconnect: vi.fn(), getLocations: vi.fn(), setLocation: vi.fn(),
  },
}));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission: () => true }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TOKEN = 'EAAAl_abcdefghijklmnopqrstuvwxyz0123';
const notConnected: SquareStatus = {
  connected: false, ready: false, webhookUrl: 'https://api.example.test/api/webhooks/square/t1',
  autoWebhook: true, hasWebhookKey: false,
};
const connected: SquareStatus = {
  ...notConnected, connected: true, ready: true, environment: 'sandbox', tokenHint: 'a1b2', state: 'active',
  hasWebhookKey: true, locationId: 'L1', locationName: 'Main shop', locationCurrency: 'USD',
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SquarePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SquarePage', () => {
  beforeEach(() => {
    vi.mocked(squareService.getStatus).mockReset();
    vi.mocked(squareService.connect).mockReset();
    vi.mocked(squareService.getLocations).mockReset();
    vi.mocked(squareService.setLocation).mockReset();
  });

  it('connects with the token and environment the tenant enters', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue(notConnected);
    vi.mocked(squareService.connect).mockResolvedValue(connected);
    renderPage();
    await userEvent.click(await screen.findByRole('radio', { name: 'Production (real money)' }));
    await userEvent.type(screen.getByLabelText('Square access token'), TOKEN);
    await userEvent.click(screen.getByRole('button', { name: 'Test and connect' }));
    expect(squareService.connect).toHaveBeenCalledWith({
      accessToken: TOKEN, environment: 'production', locationId: '', webhookKey: '',
    });
    const card = await screen.findByRole('region', { name: 'Square connection' });
    expect(within(card).getByText('Sandbox')).toBeInTheDocument();
    expect(within(card).getByText('Main shop')).toBeInTheDocument();
  });

  it('asks for a token before it calls Square', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue(notConnected);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Test and connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/access token/i);
    expect(squareService.connect).not.toHaveBeenCalled();
  });

  it('shows the saved token masked, never the token itself', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue(connected);
    renderPage();
    expect(await screen.findByText('•••• a1b2')).toBeInTheDocument();
    expect(screen.queryByLabelText('Square access token')).not.toBeInTheDocument();
  });

  it('makes the tenant pick a location when the account has several', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue({ ...connected, ready: false, locationId: '', locationName: '' });
    vi.mocked(squareService.getLocations).mockResolvedValue([
      { id: 'L1', name: 'Main shop', currency: 'USD' },
      { id: 'L2', name: 'Warehouse', currency: 'USD' },
    ]);
    vi.mocked(squareService.setLocation).mockResolvedValue(connected);
    renderPage();
    await userEvent.click(await screen.findByRole('radio', { name: 'Warehouse (USD)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save location' }));
    expect(squareService.setLocation).toHaveBeenCalledWith('L2');
  });

  it('opens the location picker from the Change location button and closes it on cancel', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue(connected);
    vi.mocked(squareService.getLocations).mockResolvedValue([{ id: 'L1', name: 'Main shop', currency: 'USD' }]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Change location' }));
    expect(await screen.findByRole('radio', { name: 'Main shop (USD)' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Change location' })).toBeInTheDocument();
  });

  it('tells a tenant with a refused token to enter a new one', async () => {
    vi.mocked(squareService.getStatus).mockResolvedValue({
      ...connected, state: 'auth_error', ready: false, message: 'Square refused the saved access token.',
    });
    renderPage();
    expect(await screen.findByText('Authentication error')).toBeInTheDocument();
    expect(screen.getByText('Refused by Square')).toBeInTheDocument();
  });
});
