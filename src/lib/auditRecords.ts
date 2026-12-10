// Where an audit entry's record lives, and the colour its module has in the
// sidebar (config/sidebarNav.ts). Literal class strings so Tailwind keeps them.

interface AuditModule {
  path: string;
  color: string;
}

const MODULES: Record<string, AuditModule> = {
  lead: { path: '/crm/lead', color: 'text-amber-500' },
  prospect: { path: '/crm/prospect', color: 'text-sky-500' },
  customer: { path: '/crm/customer', color: 'text-blue-600' },
  estimate: { path: '/sales/estimate', color: 'text-teal-600' },
  quote: { path: '/sales/quote', color: 'text-cyan-600' },
  sales_order: { path: '/sales/sales_order', color: 'text-emerald-600' },
  invoice: { path: '/sales/invoice', color: 'text-violet-500' },
  payment: { path: '/sales/payment', color: 'text-green-600' },
  credit_memo: { path: '/sales/credit_memo', color: 'text-rose-500' },
  refund: { path: '/sales/refund', color: 'text-red-500' },
  vendor: { path: '/purchases/vendor', color: 'text-indigo-500' },
  requisition: { path: '/purchases/requisition', color: 'text-amber-500' },
  purchase_order: { path: '/purchases/purchase_order', color: 'text-orange-500' },
  item_receipt: { path: '/purchases/item_receipt', color: 'text-lime-600' },
  vendor_bill: { path: '/purchases/vendor_bill', color: 'text-teal-600' },
  vendor_payment: { path: '/purchases/vendor_payment', color: 'text-green-600' },
  vendor_credit: { path: '/purchases/vendor_credit', color: 'text-rose-500' },
  expense: { path: '/purchases/expense', color: 'text-fuchsia-500' },
  cash_transfer: { path: '/finance/journal-entries', color: 'text-sky-600' },
  employee: { path: '/config/employees', color: 'text-indigo-500' },
  inventory_item: { path: '/inventory/item', color: 'text-violet-600' },
};

const DEFAULT_COLOR = 'text-stone-600';

/** Colour class for an entry's record number. */
export function auditModuleColor(resource: string): string {
  return MODULES[resource]?.color ?? DEFAULT_COLOR;
}

/** The record's Audit tab, or null when the resource has no record page. */
export function auditRecordPath(resource: string, resourceId: string): string | null {
  const module = MODULES[resource];
  if (!module || !resourceId) return null;
  return `${module.path}/${encodeURIComponent(resourceId)}?tab=audit`;
}
