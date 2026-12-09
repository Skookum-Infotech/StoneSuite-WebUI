import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InvoicePayOnlineCard } from './InvoicePayOnlineCard';
import { payLinkService } from '@/services/payLinkService';
import { isPortalSession } from '@/store/useAuthStore';
import type { ProviderPayLink } from '@/types/payLink';

vi.mock('@/services/payLinkService', () => ({
  payLinkService: { getPayLinks: vi.fn(), createPayLink: vi.fn() },
}));
vi.mock('@/store/useAuthStore', () => ({ isPortalSession: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const STRIPE_LINK = 'https://buy.stripe.com/test_abc';
const SQUARE_LINK = 'https://square.link/u/xyz';
const stripe = (url = STRIPE_LINK): ProviderPayLink => ({ provider: 'stripe', enabled: true, url });
const square = (url = SQUARE_LINK): ProviderPayLink => ({ provider: 'square', enabled: true, url });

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
    vi.mocked(payLinkService.getPayLinks).mockReset();
    vi.mocked(payLinkService.createPayLink).mockReset();
  });

  // Same tab, so the provider can bring the payer back to where they started.
  it('gives a customer a Pay Online link in the same tab', async () => {
    vi.mocked(isPortalSession).mockReturnValue(true);
    vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe()] });
    renderCard('SENT', false);
    const link = await screen.findByRole('link', { name: /pay this invoice online/i });
    expect(link).toHaveAttribute('href', STRIPE_LINK);
    expect(link).not.toHaveAttribute('target');
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
  });

  it('lets staff open and copy the link', async () => {
    vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe()] });
    renderCard();
    const link = await screen.findByRole('link', { name: /open the payment page/i });
    expect(link).toHaveAttribute('href', STRIPE_LINK);
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByRole('button', { name: /copy payment link/i })).toBeInTheDocument();
  });

  it('says how much is due, in place of the usual card', async () => {
    vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe()] });
    renderCard();
    const section = await screen.findByRole('region', { name: /online payment/i });
    expect(section).toHaveTextContent('$15,625.00');
    expect(section).toHaveTextContent('Balance due');
    expect(section).toHaveTextContent('Secured by Stripe');
    expect(screen.queryByText('Usual card')).not.toBeInTheDocument();
  });

  it('creates a missing link on request, for the one provider', async () => {
    vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe('')] });
    vi.mocked(payLinkService.createPayLink).mockResolvedValue({ providers: [stripe()] });
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: /create payment link/i }));
    expect(payLinkService.createPayLink).toHaveBeenCalledWith('inv-1', 'stripe');
    expect(await screen.findByRole('link', { name: /open the payment page/i })).toHaveAttribute('href', STRIPE_LINK);
  });

  it('leaves the usual card when the tenant takes no online payments', async () => {
    vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [] });
    renderCard();
    await waitFor(() => expect(payLinkService.getPayLinks).toHaveBeenCalled());
    expect(screen.getByText('Usual card')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it.each(['DRFT', 'PAID', 'VOID'])('asks nothing for a %s invoice', (statusCode) => {
    renderCard(statusCode);
    expect(screen.getByText('Usual card')).toBeInTheDocument();
    expect(payLinkService.getPayLinks).not.toHaveBeenCalled();
  });

  describe('with both Stripe and Square connected', () => {
    it('shows one pay button and a switch between the providers', async () => {
      vi.mocked(isPortalSession).mockReturnValue(true);
      vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe(), square()] });
      renderCard('SENT', false);
      expect(await screen.findByRole('link', { name: 'Pay by card (Stripe)' })).toHaveAttribute('href', STRIPE_LINK);
      expect(screen.queryByRole('link', { name: 'Pay with Square' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'Square' }));
      expect(screen.getByRole('link', { name: 'Pay with Square' })).toHaveAttribute('href', SQUARE_LINK);
      expect(screen.getByRole('region', { name: /online payment/i })).toHaveTextContent('Secured by Stripe and Square');
    });

    it('gives staff the chosen provider link to open and copy', async () => {
      vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe(), square()] });
      renderCard();
      expect(await screen.findByRole('link', { name: 'Open the Stripe payment page' })).toHaveAttribute('href', STRIPE_LINK);
      await userEvent.click(screen.getByRole('radio', { name: 'Square' }));
      expect(screen.getByRole('link', { name: 'Open the Square payment page' })).toHaveAttribute('href', SQUARE_LINK);
      expect(screen.getByRole('button', { name: 'Copy Square payment link' })).toBeInTheDocument();
    });

    it('creates only the chosen provider missing link', async () => {
      vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [stripe(), square('')] });
      vi.mocked(payLinkService.createPayLink).mockResolvedValue({ providers: [stripe(), square()] });
      renderCard();
      await userEvent.click(await screen.findByRole('radio', { name: 'Square' }));
      await userEvent.click(screen.getByRole('button', { name: 'Create Square payment link' }));
      expect(payLinkService.createPayLink).toHaveBeenCalledWith('inv-1', 'square');
      expect(await screen.findByRole('link', { name: 'Open the Square payment page' })).toBeInTheDocument();
    });

    it('shows a customer only the providers that have a link', async () => {
      vi.mocked(isPortalSession).mockReturnValue(true);
      vi.mocked(payLinkService.getPayLinks).mockResolvedValue({ providers: [square()] });
      renderCard('SENT', false);
      expect(await screen.findByRole('link', { name: /pay this invoice online/i })).toHaveAttribute('href', SQUARE_LINK);
      expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    });
  });
});
