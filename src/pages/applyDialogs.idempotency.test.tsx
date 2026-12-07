import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';
import type { ReactElement } from 'react';
import type * as TenantClientModule from '@/api/tenantClient';
import type { Payment } from '@/types/payment';
import type { VendorCredit } from '@/types/vendorCredit';
import type { VendorPayment } from '@/types/vendorPayment';

// Only the HTTP client is faked, so each case covers the dialog through to the
// header that leaves the browser.
const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/api/tenantClient', async (importOriginal) => ({
  ...(await importOriginal<typeof TenantClientModule>()),
  tenantClient: http,
}));

type PickerProps = { onChange: (ref: { id: string; number: string; balanceDue: number }) => void };
const picker = vi.hoisted(() => ({
  stub: (kind: string) => ({ onChange }: PickerProps) => (
    <>
      {['1', '2'].map((n) => (
        <button key={n} type="button" onClick={() => onChange({ id: `${kind}-${n}`, number: n, balanceDue: 1000 })}>
          {`Pick ${n}`}
        </button>
      ))}
    </>
  ),
}));
vi.mock('@/pages/sales/components/InvoicePicker', () => ({ InvoicePicker: picker.stub('inv') }));
vi.mock('@/pages/purchases/vendor-payment/components/VendorBillPicker', () => ({ VendorBillPicker: picker.stub('bill') }));
vi.mock('@/services/lookupService', () => ({
  lookupService: { getCrmLookups: vi.fn().mockResolvedValue({ currencies: [] }) },
}));
vi.mock('@/hooks/useUserPermissions', () => ({
  useUserPermissions: () => ({ grants: [], isLoading: false, hasPermission: () => true }),
}));
vi.mock('@/hooks/useWorkflows', () => ({
  useWorkflows: () => ({ isWorkflowEnabled: () => false, isLoading: false }),
}));

import PaymentDetailPage from './sales/PaymentDetailPage';
import { ApplyCreditMemoDialog } from './sales/components/ApplyCreditMemoDialog';
import { ApplyToBillDialog as ApplyPaymentToBill } from './purchases/vendor-payment/components/ApplyToBillDialog';
import { ApplyToBillDialog as ApplyCreditToBill } from './purchases/vendor-credit/components/ApplyToBillDialog';
import { ApplyExistingPaymentDialog } from './purchases/vendor-bill/components/ApplyExistingPaymentDialog';
import { paymentService } from '@/services/paymentService';
import { vendorPaymentService } from '@/services/vendorPaymentService';

const noop = () => {};
const vendor = { id: 'ven-1', name: 'Quarry Co' };

const payment = {
  id: 'pay-1', paymentNumber: 'PAY-1', status: 'Approved', statusCode: 'APPV', approvalStatus: 'none',
  approvers: [], customer: { id: 'cust-1', name: 'Acme' }, amount: 1000, appliedTotal: 0,
  unappliedAmount: 1000, applications: [], customFields: {}, paymentDate: '2026-09-01',
  createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z',
} as unknown as Payment;

const vendorPayment = (unappliedAmount: number) =>
  ({ id: 'vp-1', vendor, unappliedAmount, applications: [] }) as unknown as VendorPayment;
const vendorCredit = (unappliedAmount: number) =>
  ({ id: 'vc-1', vendor, unappliedAmount, applications: [] }) as unknown as VendorCredit;
const unappliedPayments = ['1', '2'].map(
  (n) => ({ id: `vp-${n}`, vendorPaymentNumber: `VP-${n}`, vendor, unappliedAmount: 1000, statusCode: 'APPV' }),
) as unknown as VendorPayment[];

type User = ReturnType<typeof userEvent.setup>;

interface Case {
  name: string;
  url: string;
  detailKey: QueryKey;
  /** `left` is the unapplied or due balance the page currently shows. */
  ui: (left: number) => ReactElement;
  open?: (user: User) => Promise<void>;
  /** Selects the first or second invoice, bill or payment. */
  pick: (user: User, n: '1' | '2') => Promise<void>;
}

const pickStub = async (user: User, n: '1' | '2') => {
  await user.click(screen.getByRole('button', { name: `Pick ${n}` }));
};

const CASES: Case[] = [
  {
    name: 'payment to invoice',
    url: '/tenant/payments/pay-1/apply',
    detailKey: ['payment', 'pay-1'],
    ui: () => (
      <Routes>
        <Route path="/:id" element={<PaymentDetailPage />} />
      </Routes>
    ),
    open: async (user) => {
      await user.click(await screen.findByRole('button', { name: /^applications/i }));
      await user.click(screen.getByRole('button', { name: 'Apply to invoice' }));
    },
    pick: pickStub,
  },
  {
    name: 'credit memo to invoice',
    url: '/tenant/credit-memos/cm-1/apply',
    detailKey: ['creditMemo', 'cm-1'],
    ui: (left) => (
      <ApplyCreditMemoDialog
        creditMemoId="cm-1" customer={{ id: 'cust-1', name: 'Acme' }} unappliedAmount={left}
        excludeIds={[]} onClose={noop} onApplied={noop}
      />
    ),
    pick: pickStub,
  },
  {
    name: 'vendor payment to bill',
    url: '/tenant/vendor-payments/vp-1/apply',
    detailKey: ['vendor-payment', 'vp-1'],
    ui: (left) => <ApplyPaymentToBill payment={vendorPayment(left)} onClose={noop} onApplied={noop} />,
    pick: pickStub,
  },
  {
    name: 'vendor credit to bill',
    url: '/tenant/vendor-credits/vc-1/apply',
    detailKey: ['vendor-credit', 'vc-1'],
    ui: (left) => <ApplyCreditToBill credit={vendorCredit(left)} onClose={noop} onApplied={noop} />,
    pick: pickStub,
  },
  {
    name: 'existing vendor payment to this bill',
    url: '/tenant/vendor-payments/vp-1/apply',
    detailKey: ['vendor-bill', 'bill-1'],
    ui: (left) => <ApplyExistingPaymentDialog vendorBillId="bill-1" vendor={vendor} balanceDue={left} onClose={noop} />,
    pick: async (user, n) => {
      await user.click(await screen.findByRole('combobox'));
      await user.click(await screen.findByRole('option', { name: new RegExp(`VP-${n}`) }));
    },
  },
];

// Each case drives a real dialog (one a whole page), which can pass the 5s default
// on a loaded runner.
vi.setConfig({ testTimeout: 20_000 });

const lostReply = () => new AxiosError('Network Error', AxiosError.ERR_NETWORK);
const rejected = () =>
  new AxiosError('Bad Request', AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status: 400, data: { message: 'Amount exceeds the balance.' },
  } as AxiosResponse);

async function openDialog(c: Case) {
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const tree = (left: number) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/pay-1']}>{c.ui(left)}</MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree(1000));
  await c.open?.(user);

  const dialog = () => within(screen.getByRole('dialog', { name: /^apply/i }));
  const applyButton = () => dialog().getByRole('button', { name: 'Apply' });
  const setAmount = async (value: string) => {
    await user.clear(dialog().getByRole('spinbutton'));
    await user.type(dialog().getByRole('spinbutton'), value);
  };
  /** Clicks Apply and waits for that attempt to settle. */
  const submit = async () => {
    const before = http.post.mock.calls.length;
    await user.click(applyButton());
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(before + 1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Applying…' })).toBeNull());
  };
  return { user, invalidate, applyButton, setAmount, submit, rerender: (left: number) => view.rerender(tree(left)) };
}

const sentKey = (call: number): string => http.post.mock.calls[call][2].headers['Idempotency-Key'];

beforeEach(() => {
  vi.restoreAllMocks();
  http.get.mockReset().mockResolvedValue({ data: {} });
  http.post.mockReset().mockRejectedValue(lostReply());
  vi.spyOn(paymentService, 'getPayment').mockResolvedValue(payment);
  vi.spyOn(vendorPaymentService, 'searchVendorPayments').mockResolvedValue({
    records: unappliedPayments,
  } as Awaited<ReturnType<typeof vendorPaymentService.searchVendorPayments>>);
});

describe.each(CASES)('applying a $name', (c) => {
  it('retries an unchanged request with the same key', async () => {
    const d = await openDialog(c);
    await c.pick(d.user, '1');
    await d.setAmount('300');
    await d.submit();
    await d.submit();

    expect(http.post.mock.calls[0][0]).toBe(c.url);
    expect(sentKey(0)).toBeTruthy();
    expect(sentKey(1)).toBe(sentKey(0));
    expect(http.post.mock.calls[1][1]).toEqual(http.post.mock.calls[0][1]);
  });

  it('sends a new key when the amount or the target changes', async () => {
    const d = await openDialog(c);
    await c.pick(d.user, '1');
    await d.setAmount('300');
    await d.submit();
    await d.setAmount('200');
    await d.submit();
    await c.pick(d.user, '2');
    await d.setAmount('200');
    await d.submit();

    expect(new Set([sentKey(0), sentKey(1), sentKey(2)]).size).toBe(3);
  });

  it('refetches the balance after a failed apply', async () => {
    const d = await openDialog(c);
    await c.pick(d.user, '1');
    await d.setAmount('300');
    await d.submit();

    expect(d.invalidate).toHaveBeenCalledWith({ queryKey: c.detailKey });
  });
});

// These three cap the amount against the balances on screen, which already
// include the first attempt once they have been refetched.
const CAPPED = CASES.slice(2);

describe.each(CAPPED)('applying a $name after the balance refreshed', (c) => {
  it('still lets an unanswered request be retried', async () => {
    const d = await openDialog(c);
    await c.pick(d.user, '1');
    await d.setAmount('600');
    await d.submit();
    d.rerender(400);

    expect(d.applyButton()).toBeEnabled();
    await d.submit();
    expect(sentKey(1)).toBe(sentKey(0));
  });

  it('keeps the cap for a request the server refused', async () => {
    http.post.mockRejectedValue(rejected());
    const d = await openDialog(c);
    await c.pick(d.user, '1');
    await d.setAmount('600');
    await d.submit();
    d.rerender(400);

    expect(d.applyButton()).toBeDisabled();
  });
});
