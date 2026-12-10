import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { salesOrderService } from '@/services/salesOrderService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors CrmSubTabsPanel's AuditContent, but reads from
// salesOrderService.getAudit (/api/tenant/sales-orders/{uuid}/audit) rather
// than the generic CRM audit endpoint.
export function SalesOrderAuditTab({ orderId }: { orderId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['sales-order-audit', orderId],
    queryFn: () => salesOrderService.getAudit(orderId!),
    enabled: Boolean(orderId),
  });

  if (!orderId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the order.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

