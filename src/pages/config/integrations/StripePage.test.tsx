import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import StripePage from './StripePage';
import { stripeService } from '@/services/stripeService';
import type { StripeStatus } from '@/types/stripe';

vi.mock('@/services/stripeService', () => ({
  stripeService: { getStatus: vi.fn(), connect: vi.fn(), check: vi.fn(), disconnect: vi.fn() },
}));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission: () => true }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const URL_FOR_TENANT = 'https://api.example.test/api/webhooks/stripe/t1';
const notConnected: StripeStatus = {
  connected: false, ready: false, webhookUrl: URL_FOR_TENANT, autoWebhook: true, hasWebhookSecret: false,
};
const connected: StripeStatus = {
  ...notConnected, connected: true, ready: true, mode: 'test', keyHint: 'a1b2', state: 'active', hasWebhookSecret: true,
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <StripePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('StripePage', () => {
  beforeEach(() => {
    vi.mocked(stripeService.getStatus).mockReset();
    vi.mocked(stripeService.connect).mockReset();
  });

  it('connects with the key the tenant enters and shows its mode', async () => {
    vi.mocked(stripeService.getStatus).mockResolvedValue(notConnected);
    vi.mocked(stripeService.connect).mockResolvedValue(connected);
    renderPage();
    await userEvent.type(await screen.findByLabelText('Stripe secret key'), 'rk_test_abc123');
    expect(screen.getByText('Test mode key')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Test and connect' }));
    expect(stripeService.connect).toHaveBeenCalledWith({ secretKey: 'rk_test_abc123', webhookSecret: '' });
    expect(await screen.findByText('Test mode')).toBeInTheDocument();
  });

  it('does not send a publishable key', async () => {
    vi.mocked(stripeService.getStatus).mockResolvedValue(notConnected);
    renderPage();
    await userEvent.type(await screen.findByLabelText('Stripe secret key'), 'pk_test_abc123');
    await userEvent.click(screen.getByRole('button', { name: 'Test and connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/sk_ or rk_/);
    expect(stripeService.connect).not.toHaveBeenCalled();
  });

  it('warns that payments are not recorded without a signing secret', async () => {
    vi.mocked(stripeService.getStatus).mockResolvedValue({
      ...connected, ready: false, hasWebhookSecret: false, autoWebhook: false,
    });
    renderPage();
    expect(await screen.findByText(/no payment links are created/i)).toBeInTheDocument();
    expect(screen.getByText(URL_FOR_TENANT)).toBeInTheDocument();
  });

  it('says when Stripe refused the key', async () => {
    vi.mocked(stripeService.getStatus).mockResolvedValue({
      ...connected, ready: false, state: 'auth_error', message: 'Stripe refused the saved key.',
    });
    renderPage();
    expect(await screen.findByText('Authentication error')).toBeInTheDocument();
    expect(screen.getByText('Stripe refused the saved key.')).toBeInTheDocument();
  });
});
