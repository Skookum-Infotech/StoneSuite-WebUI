// Every create page against the real services and axios client, with only the
// network faked: what is asserted is the header that would leave the browser.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import type { ComponentType } from 'react';
import type * as ItemReceiptForm from '@/lib/itemReceiptForm';
import { DataMemoryRouter } from '@/test/DataMemoryRouter';
import { pickOption } from '@/test/selectHelpers';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/hooks/useUserPermissions', () => ({
  useUserPermissions: () => ({ hasPermission: () => true, isLoading: false }),
}));
vi.mock('@/hooks/useInventoryLookups', () => {
  const lookups = {
    warehouses: [
      { id: 'wh-1', warehouseId: 1, name: 'Main Yard', isDefault: true },
      { id: 'wh-2', warehouseId: 2, name: 'Annex', isDefault: false },
    ],
    adjustmentReasons: [],
  };
  return { useInventoryLookups: () => ({ lookups, isLoading: false, error: null }) };
});
vi.mock('@/components/crm/CrmSubTabsPanel', async () => {
  const React = await import('react');
  return {
    EditableFilesPanel: React.forwardRef(function EditableFilesPanel() { return null; }),
  };
});
vi.mock('@/lib/itemReceiptForm', async (importOriginal) => ({
  ...(await importOriginal<typeof ItemReceiptForm>()),
  mergeReceiptLines: () => [],
  validateReceiptHeader: () => [],
  validateReceiptLines: () => [],
  isPurchaseOrderReceivable: () => true,
}));

const stubs = vi.hoisted(() => () => import('@/test/createFormStubs'));
vi.mock('@/pages/sales/components/SalesOrderFormBody', async () => ({ SalesOrderFormBody: (await stubs()).SalesOrderBody }));
vi.mock('@/pages/sales/components/QuoteFormBody', async () => ({ QuoteFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/sales/components/EstimateFormBody', async () => ({ EstimateFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/sales/components/InvoiceFormBody', async () => ({ InvoiceFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/sales/components/CreditMemoFormBody', async () => ({ CreditMemoFormBody: (await stubs()).CreditMemoBody }));
vi.mock('@/pages/sales/components/CustomerPicker', async () => ({ CustomerPicker: (await stubs()).CustomerPickerStub }));
vi.mock('@/pages/purchases/purchase-order/components/PurchaseOrderFormBody', async () => ({ PurchaseOrderFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/purchases/requisition/components/RequisitionFormBody', async () => ({ RequisitionFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/purchases/vendor-bill/components/VendorBillFormBody', async () => ({ VendorBillFormBody: (await stubs()).PartyBody }));
vi.mock('@/pages/purchases/vendor-payment/components/VendorPaymentFormBody', async () => ({ VendorPaymentFormBody: (await stubs()).VendorObjectBody }));
vi.mock('@/pages/purchases/vendor-credit/components/VendorCreditFormBody', async () => ({ VendorCreditFormBody: (await stubs()).VendorObjectBody }));
vi.mock('@/pages/purchases/expense/components/ExpenseFormBody', async () => ({ ExpenseFormBody: (await stubs()).CustomFieldBody }));
vi.mock('@/pages/purchases/item-receipt/components/ItemReceiptFormBody', async () => ({ ItemReceiptFormBody: (await stubs()).CustomFieldBody }));
vi.mock('@/pages/inventory/adjustment/components/AdjustmentLinesEditor', async () => ({ AdjustmentLinesEditor: (await stubs()).StockLinesStub }));
vi.mock('@/pages/inventory/transfer/components/TransferLinesEditor', async () => ({ TransferLinesEditor: (await stubs()).StockLinesStub }));
vi.mock('@/pages/config/employees/components/EmployeeFormBody', async () => ({ EmployeeFormBody: (await stubs()).EmployeeBody }));
vi.mock('@/pages/inventory/bin-transfer/components/BinTransferEditor', async () => {
  const React = await import('react');
  return {
    BinTransferEditor: ({ onSubmit, status }: {
      onSubmit: (input: unknown, markClean: () => void) => void;
      status: { isPending: boolean };
    }) => {
      const [notes, setNotes] = React.useState('first');
      return (
        <form onSubmit={(e) => { e.preventDefault(); onSubmit({ notes, lines: [] }, () => {}); }}>
          <button type="button" onClick={() => setNotes('first')}>Fill form</button>
          <button type="button" onClick={() => setNotes('changed')}>Edit form</button>
          <button type="submit" disabled={status.isPending}>Save Draft</button>
        </form>
      );
    },
  };
});

import { apiClient } from '@/api/client';
import { itemReceiptService } from '@/services/itemReceiptService';
import { purchaseOrderService } from '@/services/purchaseOrderService';
import AddSalesOrderPage from './sales/AddSalesOrderPage';
import AddQuotePage from './sales/AddQuotePage';
import AddEstimatePage from './sales/AddEstimatePage';
import AddInvoicePage from './sales/AddInvoicePage';
import AddPaymentPage from './sales/AddPaymentPage';
import AddRefundPage from './sales/AddRefundPage';
import AddCreditMemoPage from './sales/AddCreditMemoPage';
import AddPurchaseOrderPage from './purchases/purchase-order/AddPurchaseOrderPage';
import AddRequisitionPage from './purchases/requisition/AddRequisitionPage';
import AddVendorBillPage from './purchases/vendor-bill/AddVendorBillPage';
import AddVendorPaymentPage from './purchases/vendor-payment/AddVendorPaymentPage';
import AddVendorCreditPage from './purchases/vendor-credit/AddVendorCreditPage';
import AddExpensePage from './purchases/expense/AddExpensePage';
import ReceiveItemsPage from './purchases/item-receipt/ReceiveItemsPage';
import AddAdjustmentPage from './inventory/adjustment/AddAdjustmentPage';
import AddCountPage from './inventory/count/AddCountPage';
import AddTransferPage from './inventory/transfer/AddTransferPage';
import AddBinTransferPage from './inventory/bin-transfer/AddBinTransferPage';
import AddEmployeePage from './config/employees/AddEmployeePage';

// These render whole pages, which outruns the default limits on a busy machine.
const PAGE_TEST_TIMEOUT_MS = 30_000;
const PAGE_WAIT_TIMEOUT_MS = 5_000;
vi.setConfig({ testTimeout: PAGE_TEST_TIMEOUT_MS });
configure({ asyncUtilTimeout: PAGE_WAIT_TIMEOUT_MS });

type User = ReturnType<typeof userEvent.setup>;
interface PageCase {
  name: string;
  Page: ComponentType;
  url: string;
  search?: string;
  /** Anything the stubs cannot do to make the form saveable. */
  fill?: (user: User) => Promise<void>;
  /** Overrides the stubs' "Edit form" for pages whose fields are inline. */
  edit?: (user: User) => Promise<void>;
}

const clickFill = (user: User) => user.click(screen.getByRole('button', { name: 'Fill form' }));
const notesBox = () => document.querySelector('textarea') as HTMLTextAreaElement;

const PAGES: PageCase[] = [
  { name: 'sales order', Page: AddSalesOrderPage, url: '/tenant/sales-orders' },
  { name: 'quote', Page: AddQuotePage, url: '/tenant/quotes' },
  { name: 'estimate', Page: AddEstimatePage, url: '/tenant/estimates' },
  { name: 'invoice', Page: AddInvoicePage, url: '/tenant/invoices' },
  { name: 'payment', Page: AddPaymentPage, url: '/tenant/payments', fill: async (user) => {
    await clickFill(user);
    await user.type(screen.getByRole('spinbutton', { name: /^amount/i }), '10');
  } },
  { name: 'refund', Page: AddRefundPage, url: '/tenant/refunds' },
  { name: 'credit memo', Page: AddCreditMemoPage, url: '/tenant/credit-memos' },
  { name: 'purchase order', Page: AddPurchaseOrderPage, url: '/tenant/purchase-orders' },
  { name: 'requisition', Page: AddRequisitionPage, url: '/tenant/requisitions' },
  { name: 'vendor bill', Page: AddVendorBillPage, url: '/tenant/vendor-bills' },
  { name: 'vendor payment', Page: AddVendorPaymentPage, url: '/tenant/vendor-payments' },
  { name: 'vendor credit', Page: AddVendorCreditPage, url: '/tenant/vendor-credits' },
  { name: 'expense', Page: AddExpensePage, url: '/tenant/expenses' },
  { name: 'item receipt', Page: ReceiveItemsPage, url: '/tenant/item-receipts', search: '?po=po-1' },
  { name: 'inventory adjustment', Page: AddAdjustmentPage, url: '/tenant/inventory/adjustments' },
  { name: 'inventory count', Page: AddCountPage, url: '/tenant/inventory/counts',
    fill: async () => {},
    edit: async (user) => { await user.type(notesBox(), 'changed'); } },
  { name: 'inventory transfer', Page: AddTransferPage, url: '/tenant/inventory/transfers', fill: async (user) => {
    await clickFill(user);
    // The second location select is "To Location".
    await pickOption(screen.getAllByRole('combobox')[1], 'Annex');
  } },
  { name: 'bin transfer', Page: AddBinTransferPage, url: '/tenant/inventory/bin-transfers' },
  { name: 'employee', Page: AddEmployeePage, url: '/tenant/employees' },
];

const CREATED = { id: 'new-1', number: 'N-1', lines: [], items: [], applications: [] };
const CREATED_BODY = Object.fromEntries(
  ['salesOrder', 'quote', 'estimate', 'invoice', 'payment', 'refund', 'creditMemo', 'purchaseOrder', 'requisition',
    'vendorBill', 'vendorPayment', 'vendorCredit', 'expense', 'itemReceipt', 'adjustment', 'count', 'transfer',
    'binTransfer', 'employee'].map((key) => [key, CREATED]),
);

let sent: InternalAxiosRequestConfig[] = [];
let outcome: 'timeout' | 'ok' | 'hang' = 'timeout';
const originalAdapter = apiClient.defaults.adapter;

const fakeNetwork: AxiosAdapter = (config) => {
  const respond = (data: unknown) => Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config });
  const isCreate = config.method === 'post' && PAGES.some((p) => p.url === config.url);
  if (!isCreate) return respond({ success: true });
  sent.push(config);
  if (outcome === 'ok') return respond({ success: true, ...CREATED_BODY });
  if (outcome === 'hang') return new Promise(() => {});
  return Promise.reject(new AxiosError('timeout exceeded', 'ECONNABORTED', config));
};

const keyOf = (index: number) => String(sent[index].headers['Idempotency-Key']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const submitButtons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('button[type="submit"]'));
const submit = () => fireEvent.submit(document.querySelector('form') as HTMLFormElement);

async function openFilledForm({ Page, search = '', fill = clickFill }: PageCase, user: User) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DataMemoryRouter initialEntries={[`/create${search}`]}>
        <Routes>
          <Route path="/create" element={<Page />} />
          <Route path="*" element={<p>left the form</p>} />
        </Routes>
      </DataMemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector('form')).not.toBeNull());
  await fill(user);
}

async function save(expectedRequests: number) {
  submit();
  await waitFor(() => expect(sent).toHaveLength(expectedRequests));
  if (outcome === 'timeout') {
    await waitFor(() => expect(submitButtons().every((b) => !b.disabled)).toBe(true));
  }
}

beforeEach(() => {
  sent = [];
  outcome = 'timeout';
  apiClient.defaults.adapter = fakeNetwork;
  // jsdom has no scrollIntoView, which the error banner calls.
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(purchaseOrderService, 'getPurchaseOrder').mockResolvedValue(
    { id: 'po-1', purchaseOrderNumber: 'PO-1', vendor: { name: 'Acme' }, items: [] } as never,
  );
  vi.spyOn(itemReceiptService, 'onOrderSlabs').mockResolvedValue([] as never);
});

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe.each(PAGES)('$name create page idempotency', (page) => {
  it('reuses the key on a retry, replaces it when the form changes, and starts over for the next record', async () => {
    const user = userEvent.setup();
    await openFilledForm(page, user);

    await save(1);
    await save(2);
    expect(keyOf(0)).toMatch(UUID);
    expect(keyOf(1)).toBe(keyOf(0));
    expect(sent[1].data).toBe(sent[0].data);

    await (page.edit ? page.edit(user) : user.click(screen.getByRole('button', { name: 'Edit form' })));
    outcome = 'ok';
    await save(3);
    expect(sent[2].data).not.toBe(sent[1].data);
    expect(keyOf(2)).not.toBe(keyOf(1));
    expect(await screen.findByText('left the form')).toBeInTheDocument();

    cleanup();
    await openFilledForm(page, user);
    await save(4);
    expect(new Set([keyOf(0), keyOf(2), keyOf(3)]).size).toBe(3);
  });

  it('cannot create twice from a repeated submit', async () => {
    const user = userEvent.setup();
    await openFilledForm(page, user);
    outcome = 'hang';

    await save(1);
    await waitFor(() => expect(submitButtons().every((b) => b.disabled)).toBe(true));
    submitButtons().forEach((button) => fireEvent.click(button));
    expect(sent).toHaveLength(1);
  });
});
