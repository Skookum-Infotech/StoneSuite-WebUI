import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { purchaseOrderService } from '@/services/purchaseOrderService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors EstimateAuditTab, reading from purchaseOrderService.getAudit
// (/api/tenant/purchase-orders/{uuid}/audit).
export function PurchaseOrderAuditTab({ purchaseOrderId }: { purchaseOrderId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['purchase-order-audit', purchaseOrderId],
    queryFn: () => purchaseOrderService.getAudit(purchaseOrderId!),
    enabled: Boolean(purchaseOrderId),
  });

  if (!purchaseOrderId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the purchase order.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

