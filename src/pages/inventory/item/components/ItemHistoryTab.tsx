import { useQuery } from '@tanstack/react-query';
import { History as HistoryIcon } from 'lucide-react';
import { inventoryService } from '@/services/inventoryService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { DIMENSION_UNIT_LABELS } from '@/lib/lineDimensions';
import type { InventoryItemHistoryAction, InventoryItemHistoryEntry } from '@/types/inventory';

const ACTION_LABELS: Record<InventoryItemHistoryAction, string> = {
  create: 'Item created',
  update: 'Updated',
  delete: 'Item deleted',
  activate: 'Activated',
  deactivate: 'Deactivated',
};

// The fields the server compares on save (inventory/store_update.go), named as
// the item form names them.
const FIELD_LABELS: Record<string, string> = {
  sku: 'SKU',
  name: 'Item Name',
  unitPrice: 'Selling Unit Price',
  purchaseUnitPrice: 'Purchasing Unit Price',
  tracking: 'Tracking',
  dimensionUnit: 'Length / Width Unit',
  trackStock: 'Track Stock',
  lengthMm: 'Length (mm)',
  widthMm: 'Width (mm)',
  thicknessMm: 'Thickness (mm)',
  thicknessUnit: 'Thickness Unit',
  kits: 'Kit/Packages',
  isActive: 'Active',
};

const PRICE_FIELDS = new Set(['unitPrice', 'purchaseUnitPrice']);
const BOOLEAN_LABELS: Record<string, string> = { true: 'Yes', false: 'No' };
const VALUE_LABELS: Record<string, Record<string, string>> = {
  tracking: { quantity: 'Quantity', serialized: 'Serialized' },
  dimensionUnit: DIMENSION_UNIT_LABELS,
  thicknessUnit: DIMENSION_UNIT_LABELS,
  trackStock: BOOLEAN_LABELS,
  isActive: BOOLEAN_LABELS,
};

function valueText(field: string, value: string): string {
  if (!value) return '—';
  if (PRICE_FIELDS.has(field)) return `$${value}`;
  return VALUE_LABELS[field]?.[value] ?? value;
}

/** The item's catalogue edits, in the server's order (newest first). */
export function ItemHistoryTab({ itemId }: { itemId: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['inventory-item-history', itemId],
    queryFn: () => inventoryService.getHistory(itemId),
    enabled: Boolean(itemId),
  });

  if (isLoading) return <Spinner label="Loading history…" />;
  if (error) return <ErrorNote>{apiErrorMessage(error, 'Failed to load history.')}</ErrorNote>;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      {entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-500">No history recorded yet.</p>
      ) : (
        <ul className="space-y-3">
          {entries.map((entry, i) => <HistoryRow key={i} entry={entry} />)}
        </ul>
      )}
    </div>
  );
}

function HistoryRow({ entry }: { entry: InventoryItemHistoryEntry }) {
  // Only a change to a named field has a before and an after; create and delete
  // rows carry none.
  const { field } = entry;
  return (
    <li className="flex items-start gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0">
      <HistoryIcon className="mt-0.5 size-3.5 shrink-0 text-stone-400" aria-hidden="true" />
      <div className="min-w-0 break-words">
        <p className="text-xs font-medium text-stone-800">
          {ACTION_LABELS[entry.action] ?? entry.action}
          {field && ` · ${FIELD_LABELS[field] ?? field}`}
        </p>
        {field && (
          <p className="text-xs text-stone-600">
            <span className="sr-only">from </span>
            <span className="text-stone-500">{valueText(field, entry.oldValue)}</span>
            <span className="mx-1.5 text-stone-500" aria-hidden="true">→</span>
            <span className="sr-only"> to </span>
            <span className="font-medium text-stone-800">{valueText(field, entry.newValue)}</span>
          </p>
        )}
        <p className="text-2xs text-stone-500">{new Date(entry.at).toLocaleString()} · {entry.byName}</p>
      </div>
    </li>
  );
}
