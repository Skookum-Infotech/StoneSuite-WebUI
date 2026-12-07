import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/tenantClient', () => ({
  tenantClient: { post: vi.fn() },
}));

import { tenantClient } from '@/api/tenantClient';
import { binTransferService } from './binTransferService';
import { creditMemoService } from './creditMemoService';
import { employeeService } from './employeeService';
import { estimateService } from './estimateService';
import { expenseService } from './expenseService';
import { inventoryAdjustmentService } from './inventoryAdjustmentService';
import { inventoryCountService } from './inventoryCountService';
import { inventoryTransferService } from './inventoryTransferService';
import { invoiceService } from './invoiceService';
import { itemReceiptService } from './itemReceiptService';
import { paymentService } from './paymentService';
import { purchaseOrderService } from './purchaseOrderService';
import { quoteService } from './quoteService';
import { refundService } from './refundService';
import { requisitionService } from './requisitionService';
import { salesOrderService } from './salesOrderService';
import { vendorBillService } from './vendorBillService';
import { vendorCreditService } from './vendorCreditService';
import { vendorPaymentService } from './vendorPaymentService';

const post = vi.mocked(tenantClient.post);
const PAYLOAD = { memo: 'x' };

type Create = (payload: never, idempotencyKey?: string) => Promise<unknown>;

// Every create endpoint the backend deduplicates by Idempotency-Key.
const CASES: [string, Create, string][] = [
  ['sales order', salesOrderService.createOrder, '/tenant/sales-orders'],
  ['quote', quoteService.createQuote, '/tenant/quotes'],
  ['estimate', estimateService.createEstimate, '/tenant/estimates'],
  ['invoice', invoiceService.createInvoice, '/tenant/invoices'],
  ['payment', paymentService.createPayment, '/tenant/payments'],
  ['refund', refundService.createRefund, '/tenant/refunds'],
  ['credit memo', creditMemoService.createCreditMemo, '/tenant/credit-memos'],
  ['purchase order', purchaseOrderService.createPurchaseOrder, '/tenant/purchase-orders'],
  ['requisition', requisitionService.createRequisition, '/tenant/requisitions'],
  ['vendor bill', vendorBillService.createVendorBill, '/tenant/vendor-bills'],
  ['vendor payment', vendorPaymentService.createVendorPayment, '/tenant/vendor-payments'],
  ['vendor credit', vendorCreditService.createVendorCredit, '/tenant/vendor-credits'],
  ['expense', expenseService.createExpense, '/tenant/expenses'],
  ['item receipt', itemReceiptService.createItemReceipt, '/tenant/item-receipts'],
  ['inventory adjustment', inventoryAdjustmentService.create, '/tenant/inventory/adjustments'],
  ['inventory count', inventoryCountService.create, '/tenant/inventory/counts'],
  ['inventory transfer', inventoryTransferService.create, '/tenant/inventory/transfers'],
  ['bin transfer', binTransferService.create, '/tenant/inventory/bin-transfers'],
  ['employee', employeeService.createEmployee, '/tenant/employees'],
];

beforeEach(() => {
  vi.clearAllMocks();
  // Rejecting keeps each service's response mapping out of this contract.
  post.mockRejectedValue(new Error('offline'));
});

describe.each(CASES)('%s create request contract', (_name, create, url) => {
  it('sends the key as the Idempotency-Key header', async () => {
    await expect(create(PAYLOAD as never, 'key-1')).rejects.toThrow('offline');
    expect(post).toHaveBeenCalledWith(url, PAYLOAD, { headers: { 'Idempotency-Key': 'key-1' } });
  });

  it('adds no header without a key', async () => {
    await expect(create(PAYLOAD as never)).rejects.toThrow('offline');
    expect(post).toHaveBeenCalledWith(url, PAYLOAD, undefined);
  });
});
