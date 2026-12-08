import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PaymentCompletePage from './PaymentCompletePage';
import { useAuthStore } from '@/store/useAuthStore';

vi.mock('@/store/useAuthStore', () => ({ useAuthStore: vi.fn() }));

const INVOICE_ID = '92aab354-3a2b-418b-85c4-afe60c36322d';

function renderPage(search: string, isAuthenticated: boolean) {
  vi.mocked(useAuthStore).mockImplementation(((select: (s: { isAuthenticated: boolean }) => unknown) =>
    select({ isAuthenticated })) as typeof useAuthStore);
  return render(
    <MemoryRouter initialEntries={[`/payment/complete${search}`]}>
      <PaymentCompletePage />
    </MemoryRouter>,
  );
}

describe('PaymentCompletePage', () => {
  beforeEach(() => {
    vi.mocked(useAuthStore).mockReset();
  });

  it('thanks a customer who is not signed in, without a way into the app', () => {
    renderPage(`?invoice=${INVOICE_ID}`, false);
    expect(screen.getByRole('heading', { name: /thank you/i })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('takes a signed-in user back to the invoice', () => {
    renderPage(`?invoice=${INVOICE_ID}`, true);
    expect(screen.getByRole('link', { name: /view invoice/i })).toHaveAttribute('href', `/sales/invoice/${INVOICE_ID}`);
  });

  it.each(['', '?invoice=', '?invoice=../../config', '?invoice=https://example.com'])(
    'offers no link for the address "%s"',
    (search) => {
      renderPage(search, true);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    },
  );
});
