import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import PaymentCompletePage from './PaymentCompletePage';
import { invoiceService } from '@/services/invoiceService';
import { useAuthStore } from '@/store/useAuthStore';
import type { Invoice } from '@/types/invoice';

vi.mock('@/services/invoiceService', () => ({ invoiceService: { getInvoice: vi.fn() } }));
vi.mock('@/store/useAuthStore', () => ({ useAuthStore: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

const INVOICE_ID = '92aab354-3a2b-418b-85c4-afe60c36322d';
const withStatus = (statusCode: string) => ({ statusCode, invoiceNumber: 'INVC-000015' }) as Invoice;

function renderPage(search: string, isAuthenticated: boolean) {
  vi.mocked(useAuthStore).mockImplementation(((select: (s: { isAuthenticated: boolean }) => unknown) =>
    select({ isAuthenticated })) as typeof useAuthStore);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/payment/complete${search}`]}>
        <Routes>
          <Route path="/payment/complete" element={<PaymentCompletePage />} />
          <Route path="/sales/invoice/:id" element={<p>Invoice page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('PaymentCompletePage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(useAuthStore).mockReset();
    vi.mocked(invoiceService.getInvoice).mockReset();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.info).mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('thanks a customer who is not signed in, and leaves them there', async () => {
    renderPage(`?invoice=${INVOICE_ID}`, false);
    await wait(20_000);
    expect(screen.getByRole('heading', { name: 'Thank you' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /payment successful/i })).not.toBeInTheDocument();
    expect(screen.getByText(/you can close this page/i)).toBeInTheDocument();
    expect(invoiceService.getInvoice).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('shows the success moment, then returns to the paid invoice with a toast', async () => {
    vi.mocked(invoiceService.getInvoice).mockResolvedValue(withStatus('PAID'));
    renderPage(`?invoice=${INVOICE_ID}`, true);
    await wait(500);
    expect(screen.getByRole('heading', { name: /payment successful/i })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await wait(2_500);
    expect(screen.getByText('Invoice page')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Invoice INVC-000015 is paid.', expect.anything());
  });

  it('waits for the invoice to read paid before going back', async () => {
    vi.mocked(invoiceService.getInvoice)
      .mockResolvedValueOnce(withStatus('SENT'))
      .mockResolvedValueOnce(withStatus('SENT'))
      .mockResolvedValueOnce(withStatus('SENT'))
      .mockResolvedValueOnce(withStatus('SENT'))
      .mockResolvedValue(withStatus('PAID'));
    renderPage(`?invoice=${INVOICE_ID}`, true);
    await wait(3_000);
    expect(screen.getByRole('heading', { name: /checking your payment/i })).toBeInTheDocument();
    expect(screen.queryByText('Invoice page')).not.toBeInTheDocument();
    await wait(2_000);
    expect(screen.getByText('Invoice page')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Invoice INVC-000015 is paid.', expect.anything());
  });

  it('goes back anyway if the invoice is slow to update, without claiming it is paid', async () => {
    vi.mocked(invoiceService.getInvoice).mockResolvedValue(withStatus('SENT'));
    renderPage(`?invoice=${INVOICE_ID}`, true);
    await wait(9_000);
    expect(screen.getByText('Invoice page')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith(
      'We have not seen this payment yet. The invoice updates once the payment provider confirms it.',
      expect.anything(),
    );
  });

  it.each(['', '?invoice=', '?invoice=../../config', '?invoice=https://example.com'])(
    'goes nowhere for the address "%s"',
    async (search) => {
      renderPage(search, true);
      await wait(20_000);
      expect(screen.getByRole('heading', { name: 'Thank you' })).toBeInTheDocument();
      expect(invoiceService.getInvoice).not.toHaveBeenCalled();
    },
  );
});
