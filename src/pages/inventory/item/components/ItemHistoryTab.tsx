import { useQuery } from '@tanstack/react-query';
import { History as HistoryIcon } from 'lucide-react';
import { inventoryService } from '@/services/inventoryService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote } from '@/components/tenant/ui';
import { DIMENSION_UNIT_LABELS } from '@/lib/lineDimensions';
import { TRACKING_QUANTITY, TRACKING_SERIALIZED, type InventoryItemHistoryEntry } from '@/types/inventory';

const FIELD_LABELS: Record<string, string> = {
  sku: 'SKU',
  name: 'Item Name',
  unitPrice: 'Selling Unit Price',
  purchaseUnitPrice: 'Purchasing Unit Price',
  tracking: 'Tracking',
  trackStock: 'Track Stock',
  dimensionUnit: 'Length / Width Unit',
  lengthMm: 'Length (mm)',
  widthMm: 'Width (mm)',
  thicknessMm: 'Thickness (mm)',
  thicknessUnit: 'Thickness Unit',
  isActive: 'Active',
  kits: 'Kits',
};

// Create and delete rows name no field.
const ACTION_LABELS: Record<string, string> = { create: 'Item created', delete: 'Item deleted' };

const PRICE_FIELDS = new Set(['unitPrice', 'purchaseUnitPrice']);
const BOOLEAN_TEXT: Record<string, string> = { true: 'Yes', false: 'No' };

// Stored codes, shown the way the item page shows them.
const VALUE_LABELS: Record<string, Record<string, string>> = {
  tracking: { [TRACKING_QUANTITY]: 'Quantity', [TRACKING_SERIALIZED]: 'Serialized' },
  dimensionUnit: DIMENSION_UNIT_LABELS,
  thicknessUnit: DIMENSION_UNIT_LABELS,
  trackStock: BOOLEAN_TEXT,
  isActive: BOOLEAN_TEXT,
};

function entryTitle({ field, action }: InventoryItemHistoryEntry): string {
  if (field) return FIELD_LABELS[field] ?? field;
  return ACTION_LABELS[action] ?? action;
}

function valueText(field: string, value: string): string {
  if (!value) return '—';
  if (PRICE_FIELDS.has(field)) return `$${value}`;
  return VALUE_LABELS[field]?.[value] ?? value;
}

// The item's catalogue edits, newest first: what changed, from what, to what.
export function ItemHistoryTab({ itemId }: { itemId: string }) {
  const { data: history = [], isLoading, isError, error } = useQuery({
    queryKey: ['inventory-item-history', itemId],
    queryFn: () => inventoryService.getHistory(itemId),
  });

  if (isLoading) return <Spinner label="Loading history…" />;
  if (isError) return <ErrorNote>{apiErrorMessage(error, 'Failed to load item history.')}</ErrorNote>;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      {history.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-500">No history recorded yet.</p>
      ) : (
        <ul className="space-y-3">
          {history.map((h, i) => (
            <li key={`${h.at}-${h.field}-${i}`} className="flex items-start gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0">
              <HistoryIcon className="mt-0.5 size-3.5 shrink-0 text-stone-400" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-stone-800">{entryTitle(h)}</p>
                {h.field ? (
                  <p className="break-words text-xs text-stone-600">
                    <span className="text-stone-500">Previous: </span>{valueText(h.field, h.oldValue)}
                    <span aria-hidden="true"> → </span>
                    <span className="text-stone-500">New: </span>{valueText(h.field, h.newValue)}
                  </p>
                ) : (
                  h.newValue && <p className="break-words text-xs text-stone-600">{h.newValue}</p>
                )}
                <p className="text-2xs text-stone-500">{new Date(h.at).toLocaleString()} · {h.byName}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
