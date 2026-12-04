// Optimistic concurrency across every document edit page: each must save with
// the version the user is editing, and keep their form when the server refuses.
// Form bodies and status controls are stand-ins, so one table drives all pages.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentType, ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';
import { DataMemoryRouter } from '@/test/DataMemoryRouter';
import type * as ItemReceiptForm from '@/lib/itemReceiptForm';

const { api, FormProbe, StatusProbe, body, status } = vi.hoisted(() => {
  const FormProbe = { current: null as unknown as (props: object) => ReactNode };
  const StatusProbe = { current: null as unknown as (props: object) => ReactNode };
  return {
    api: { get: vi.fn(), update: vi.fn(), transition: vi.fn() },
    FormProbe,
    StatusProbe,
    body: (name: string) => ({ [name]: (props: object) => <FormProbe.current {...props} /> }),
    status: (name: string) => ({ [name]: (props: object) => <StatusProbe.current {...props} /> }),
  };
});

vi.mock('@/services/quoteService', () => ({ quoteService: { getQuote: api.get, updateQuote: api.update, transition: api.transition } }));
vi.mock('@/services/estimateService', () => ({ estimateService: { getEstimate: api.get, updateEstimate: api.update, transition: api.transition } }));
vi.mock('@/services/salesOrderService', () => ({ salesOrderService: { getOrder: api.get, updateOrder: api.update, transition: api.transition } }));
vi.mock('@/services/invoiceService', () => ({ invoiceService: { getInvoice: api.get, updateInvoice: api.update, transition: api.transition } }));
vi.mock('@/services/paymentService', () => ({ paymentService: { getPayment: api.get, updatePayment: api.update, transition: api.transition } }));
vi.mock('@/services/refundService', () => ({ refundService: { getRefund: api.get, updateRefund: api.update, transition: api.transition } }));
vi.mock('@/services/creditMemoService', () => ({ creditMemoService: { getCreditMemo: api.get, updateCreditMemo: api.update } }));
vi.mock('@/services/requisitionService', () => ({ requisitionService: { getRequisition: api.get, updateRequisition: api.update } }));
vi.mock('@/services/vendorBillService', () => ({ vendorBillService: { getVendorBill: api.get, updateVendorBill: api.update } }));
vi.mock('@/services/vendorPaymentService', () => ({ vendorPaymentService: { getVendorPayment: api.get, updateVendorPayment: api.update } }));
vi.mock('@/services/vendorCreditService', () => ({ vendorCreditService: { getVendorCredit: api.get, updateVendorCredit: api.update } }));
vi.mock('@/services/expenseService', () => ({ expenseService: { getExpense: api.get, updateExpense: api.update } }));
// The item receipt page also reads its source order, so both services are here.
vi.mock('@/services/purchaseOrderService', () => ({
  purchaseOrderService: {
    getPurchaseOrder: (id: string) => (id === 'po-source'
      ? Promise.resolve({ id, purchaseOrderNumber: 'PO-1', vendor: { id: 'v', name: 'Vendor' }, items: [] })
      : api.get(id)),
    updatePurchaseOrder: api.update,
  },
}));
vi.mock('@/services/itemReceiptService', () => ({
  itemReceiptService: { getItemReceipt: api.get, updateItemReceipt: api.update, onOrderSlabs: () => Promise.resolve([]) },
}));
vi.mock('@/lib/itemReceiptForm', async (original) => ({
  ...(await original<typeof ItemReceiptForm>()),
  validateReceiptHeader: () => [], validateReceiptLines: () => [],
}));
vi.mock('@/hooks/useInventoryLookups', () => ({ useInventoryLookups: () => ({ lookups: { warehouses: [] } }) }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission: () => true }) }));
vi.mock('@/hooks/useScrollToError', () => ({ useScrollToError: () => null }));
vi.mock('@/services/lookupService', () => ({ lookupService: { getCrmLookups: () => Promise.resolve({ currencies: [], countries: [], states: [] }) } }));
vi.mock('@/services/tenantServices', () => ({ workflowService: { list: () => Promise.resolve([]), get: vi.fn() } }));

vi.mock('@/pages/sales/components/QuoteFormBody', () => body('QuoteFormBody'));
vi.mock('@/pages/sales/components/EstimateFormBody', () => body('EstimateFormBody'));
vi.mock('@/pages/sales/components/SalesOrderFormBody', () => body('SalesOrderFormBody'));
vi.mock('@/pages/sales/components/InvoiceFormBody', () => body('InvoiceFormBody'));
vi.mock('@/pages/sales/components/CreditMemoFormBody', () => body('CreditMemoFormBody'));
vi.mock('@/pages/sales/components/PaymentFormFields', () => body('PaymentSectionGrid'));
vi.mock('@/pages/sales/components/RefundFormFields', () => body('RefundSectionGrid'));
vi.mock('@/pages/purchases/purchase-order/components/PurchaseOrderFormBody', () => body('PurchaseOrderFormBody'));
vi.mock('@/pages/purchases/requisition/components/RequisitionFormBody', () => body('RequisitionFormBody'));
vi.mock('@/pages/purchases/vendor-bill/components/VendorBillFormBody', () => body('VendorBillFormBody'));
vi.mock('@/pages/purchases/vendor-payment/components/VendorPaymentFormBody', () => body('VendorPaymentFormBody'));
vi.mock('@/pages/purchases/vendor-credit/components/VendorCreditFormBody', () => body('VendorCreditFormBody'));
vi.mock('@/pages/purchases/expense/components/ExpenseFormBody', () => body('ExpenseFormBody'));
vi.mock('@/pages/purchases/item-receipt/components/ItemReceiptFormBody', () => body('ItemReceiptFormBody'));
vi.mock('@/pages/sales/components/QuoteStatusControl', () => status('QuoteStatusControl'));
vi.mock('@/pages/sales/components/EstimateStatusControl', () => status('EstimateStatusControl'));
vi.mock('@/pages/sales/components/SalesOrderStatusControl', () => status('SalesOrderStatusControl'));
vi.mock('@/pages/sales/components/InvoiceStatusControl', () => status('InvoiceStatusControl'));
vi.mock('@/pages/sales/components/PaymentStatusControl', () => status('PaymentStatusControl'));
vi.mock('@/pages/sales/components/RefundStatusControl', () => status('RefundStatusControl'));

import EditQuotePage from '@/pages/sales/EditQuotePage';
import EditEstimatePage from '@/pages/sales/EditEstimatePage';
import EditSalesOrderPage from '@/pages/sales/EditSalesOrderPage';
import EditInvoicePage from '@/pages/sales/EditInvoicePage';
import EditPaymentPage from '@/pages/sales/EditPaymentPage';
import EditRefundPage from '@/pages/sales/EditRefundPage';
import EditCreditMemoPage from '@/pages/sales/EditCreditMemoPage';
import EditPurchaseOrderPage from '@/pages/purchases/purchase-order/EditPurchaseOrderPage';
import EditRequisitionPage from '@/pages/purchases/requisition/EditRequisitionPage';
import EditVendorBillPage from '@/pages/purchases/vendor-bill/EditVendorBillPage';
import EditVendorPaymentPage from '@/pages/purchases/vendor-payment/EditVendorPaymentPage';
import EditVendorCreditPage from '@/pages/purchases/vendor-credit/EditVendorCreditPage';
import EditExpensePage from '@/pages/purchases/expense/EditExpensePage';
import EditItemReceiptPage from '@/pages/purchases/item-receipt/EditItemReceiptPage';
import {
  INVENTORY_ITEM_NEW_PATH, RETURN_TO_PARAM, returnRouterState,
} from '@/lib/inventoryItemReturn';
import { useInventoryItemReturnContext } from '@/hooks/useInventoryItemReturn';
import { VERSION_CONFLICT_MESSAGE } from '@/lib/versionConflict';

interface Probe {
  set?: (key: string, value: unknown) => void;
  data?: Record<string, unknown>;
  form?: Probe;
  statusControl?: ReactNode;
}

FormProbe.current = function Form(props: object) {
  const probe = props as Probe;
  const { set, data } = probe.form ?? probe;
  const inventory = useInventoryItemReturnContext();
  return (
    <>
      {probe.statusControl}
      <input aria-label="Probe" value={String(data?.memo ?? '')} onChange={(e) => set?.('memo', e.target.value)} />
      <button type="button" onClick={() => inventory?.startAddToInventory?.('Slab', { draft: {}, editId: null })}>
        Add to Inventory
      </button>
    </>
  );
};
StatusProbe.current = function Status(props: object) {
  const { onChange } = props as { onChange: (code: string) => void };
  return <button type="button" onClick={() => onChange('NEXT')}>Change status</button>;
};

interface Case {
  name: string;
  Page: ComponentType;
  statusCode?: string;
  transitions?: boolean;
  inventory?: boolean;
}

const CASES: Case[] = [
  { name: 'quote', Page: EditQuotePage, transitions: true, inventory: true },
  { name: 'estimate', Page: EditEstimatePage, transitions: true, inventory: true },
  { name: 'sales order', Page: EditSalesOrderPage, transitions: true, inventory: true },
  { name: 'invoice', Page: EditInvoicePage, transitions: true, inventory: true },
  { name: 'payment', Page: EditPaymentPage, transitions: true },
  { name: 'refund', Page: EditRefundPage, transitions: true },
  { name: 'credit memo', Page: EditCreditMemoPage },
  { name: 'purchase order', Page: EditPurchaseOrderPage, inventory: true },
  { name: 'requisition', Page: EditRequisitionPage, inventory: true },
  { name: 'vendor bill', Page: EditVendorBillPage, inventory: true },
  { name: 'vendor payment', Page: EditVendorPaymentPage },
  { name: 'vendor credit', Page: EditVendorCreditPage },
  { name: 'expense', Page: EditExpensePage },
  { name: 'item receipt', Page: EditItemReceiptPage, statusCode: 'PEND' },
];

function record(recordVersion: number, { statusCode = 'DRFT' }: Case) {
  const party = { id: 'party-1', name: 'Acme Stoneworks' };
  return {
    id: 'rec-1', status: 'Draft', statusCode, approvalStatus: 'none', gated: false,
    customer: party, vendor: party, purchaseOrder: { id: 'po-source', number: 'PO-1' },
    items: [], lines: [], applications: [], billing: {}, shipping: {}, billTo: {}, shipTo: {},
    amount: 10, subtotal: 10, grandTotal: 10, appliedTotal: 0, unappliedAmount: 10, memo: '',
    // Sales orders require one; the other mappers ignore it.
    scheduledInstallDate: '2030-01-01',
    recordVersion,
  };
}

function ReturnFromInventory() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(params.get(RETURN_TO_PARAM) ?? '/', { state: returnRouterState(null) })}>
      Back to document
    </button>
  );
}

/** One browser tab: its own router and query cache. */
async function openTab({ Page }: Case) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <DataMemoryRouter initialEntries={['/doc/rec-1/edit']}>
        <Routes>
          <Route path="/doc/:id/edit" element={<Page />} />
          <Route path={INVENTORY_ITEM_NEW_PATH} element={<ReturnFromInventory />} />
          <Route path="*" element={<div>left the editor</div>} />
        </Routes>
      </DataMemoryRouter>
    </QueryClientProvider>,
  );
  const tab = within(container);
  await tab.findByLabelText('Probe');
  return {
    tab,
    type: (value: string) => fireEvent.change(tab.getByLabelText('Probe'), { target: { value } }),
    save: () => fireEvent.submit(container.querySelector('form')!),
    // React Query notifies observers on a timer, so let one tick pass inside act.
    reload: () => act(async () => {
      await client.refetchQueries();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }),
  };
}

const sentVersion = (call = 0) => (api.update.mock.calls[call][1] as { expectedVersion?: number }).expectedVersion;
const saved = (times = 1) => waitFor(() => expect(api.update).toHaveBeenCalledTimes(times));

function conflict(): AxiosError {
  return new AxiosError('conflict', undefined, undefined, undefined, {
    status: 409, data: { message: 'This record was changed by someone else — reload and try again' },
  } as AxiosResponse);
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
});

describe.each(CASES)('$name edit page concurrency', (testCase) => {
  let version: number;
  beforeEach(() => {
    version = 3;
    api.get.mockImplementation(() => Promise.resolve(record(version, testCase)));
    api.update.mockImplementation(() => Promise.resolve(record(version + 1, testCase)));
  });

  it('saves with the loaded version', async () => {
    const page = await openTab(testCase);
    page.save();
    await saved();
    expect(sentVersion()).toBe(3);
    expect(api.update.mock.calls[0][1]).not.toHaveProperty('recordVersion');
  });

  it('keeps the editing version across a background reload', async () => {
    const page = await openTab(testCase);
    page.type('mine');
    version = 4;
    await page.reload();
    expect(page.tab.getByLabelText('Probe')).toHaveValue('mine');
    page.save();
    await saved();
    expect(sentVersion()).toBe(3);
  });

  it('follows a background reload while untouched', async () => {
    const page = await openTab(testCase);
    version = 4;
    await page.reload();
    page.save();
    await saved();
    expect(sentVersion()).toBe(4);
  });

  it('refuses the second of two tabs and keeps its unsaved edits', async () => {
    api.update.mockImplementation((_id: string, payload: { expectedVersion?: number }) => {
      if (payload.expectedVersion !== version) return Promise.reject(conflict());
      version += 1;
      return Promise.resolve(record(version, testCase));
    });
    const first = await openTab(testCase);
    const second = await openTab(testCase);
    first.type('first tab');
    second.type('second tab');

    first.save();
    await first.tab.findByText('left the editor');
    second.save();

    expect(await second.tab.findByRole('alert')).toHaveTextContent(VERSION_CONFLICT_MESSAGE);
    expect(second.tab.getByRole('alert')).not.toHaveTextContent(/reload/i);
    expect(second.tab.getByLabelText('Probe')).toHaveValue('second tab');
    expect(second.tab.queryByRole('button', { name: /reload/i })).toBeNull();
  });

  it.runIf(testCase.transitions).each([
    { name: 'advances after the user’s own status change', savedVersion: 4, expected: 4 },
    { name: 'stays put when the status change reveals another save', savedVersion: 5, expected: 3 },
  ])('$name', async ({ savedVersion, expected }) => {
    api.transition.mockImplementation(() => {
      version = savedVersion;
      return Promise.resolve(record(version, testCase));
    });
    const page = await openTab(testCase);
    page.type('mine');
    fireEvent.click(page.tab.getByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    page.save();
    await saved();
    expect(sentVersion()).toBe(expected);
  });

  it.runIf(testCase.inventory)('keeps the editing version across the Add to Inventory round trip', async () => {
    const page = await openTab(testCase);
    page.type('mine');
    fireEvent.click(page.tab.getByRole('button', { name: 'Add to Inventory' }));
    version = 4;
    fireEvent.click(await screen.findByRole('button', { name: 'Back to document' }));
    expect(await page.tab.findByLabelText('Probe')).toHaveValue('mine');
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(1));
    await page.reload();
    page.save();
    await saved();
    expect(sentVersion()).toBe(3);
  });
});
