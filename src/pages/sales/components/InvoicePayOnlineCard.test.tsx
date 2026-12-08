import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InvoicePayOnlineCard } from './InvoicePayOnlineCard';
import { stripeService } from '@/services/stripeService';
import { isPortalSession } from '@/store/useAuthStore';

vi.mock('@/services/stripeService', () => ({
  stripeService: { getPayLink: vi.fn(), createPayLink: vi.fn() },
}));
vi.mock('@/store/useAuthStore', () => ({ isPortalSession: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const LINK = 'https://buy.stripe.com/test_abc';

function renderCard(statusCode = 'SENT', canCreate = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <InvoicePayOnlineCard invoiceId="inv-1" statusCode={statusCode} canCreate={canCreate} amountDue="$15,625.00">
        <p>Usual card</p>
      </InvoicePayOnlineCard>
    </QueryClientProvider>,
  );
}

describe('InvoicePayOnlineCard', () => {
  beforeEach(() => {
    vi.mocked(isPortalSession).mockReturnValue(false);
    vi.mocked(stripeService.getPayLink).mockReset();
    vi.mocked(stripeService.createPayLink).mockReset();
  });

  // Same tab, so Stripe can bring the payer back to where they started.
  it('gives a customer a Pay Online link in the same tab', async () => {
    vi.mocked(isPortalSession).mockReturnValue(true);
    vi.mocked(stripeService.getPayLink).mockResolvedValue({ enabled: true, url: LINK });
    renderCard('SENT', false);
    const link = await screen.findByRole('link', { name: /pay this invoice online/i });
    expect(link).toHaveAttribute('href', LINK);
    expect(link).not.toHaveAttribute('target');
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
  });

  it('lets staff open and copy the link', async () => {
    vi.mocked(stripeService.getPayLink).mockResolvedValue({ enabled: true, url: LINK });
    renderCard();
    const link = await screen.findByRole('link', { name: /open the payment page/i });
    expect(link).toHaveAttribute('href', LINK);
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByRole('button', { name: /copy payment link/i })).toBeInTheDocument();
  });

  it('says how much is due, in place of the usual card', async () => {
    vi.mocked(stripeService.getPayLink).mockResolvedValue({ enabled: true, url: LINK });
    renderCard();
    const section = await screen.findByRole('region', { name: /online payment/i });
    expect(section).toHaveTextContent('$15,625.00');
    expect(section).toHaveTextContent('Balance due');
    expect(screen.queryByText('Usual card')).not.toBeInTheDocument();
  });

  it('creates a missing link on request', async () => {
    vi.mocked(stripeService.getPayLink).mockResolvedValue({ enabled: true, url: '' });
    vi.mocked(stripeService.createPayLink).mockResolvedValue({ enabled: true, url: LINK });
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: /create payment link/i }));
    expect(await screen.findByRole('link', { name: /open the payment page/i })).toHaveAttribute('href', LINK);
  });

  it('leaves the usual card when the tenant takes no online payments', async () => {
    vi.mocked(stripeService.getPayLink).mockResolvedValue({ enabled: false, url: '' });
    renderCard();
    await waitFor(() => expect(stripeService.getPayLink).toHaveBeenCalled());
    expect(screen.getByText('Usual card')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it.each(['DRFT', 'PAID', 'VOID'])('asks nothing for a %s invoice', (statusCode) => {
    renderCard(statusCode);
    expect(screen.getByText('Usual card')).toBeInTheDocument();
    expect(stripeService.getPayLink).not.toHaveBeenCalled();
  });
});
