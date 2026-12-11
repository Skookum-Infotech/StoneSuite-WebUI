import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { itemReceiptService } from '@/services/itemReceiptService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors PurchaseOrderAuditTab, reading from itemReceiptService.getAudit
// (/api/tenant/item-receipts/{uuid}/audit).
export function ItemReceiptAuditTab({ itemReceiptId }: { itemReceiptId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['item-receipt-audit', itemReceiptId],
    queryFn: () => itemReceiptService.getAudit(itemReceiptId!),
    enabled: Boolean(itemReceiptId),
  });

  if (!itemReceiptId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the item receipt.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

