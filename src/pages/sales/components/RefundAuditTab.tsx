import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { refundService } from '@/services/refundService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors PaymentAuditTab, but reads from refundService.getAudit
// (/api/tenant/refunds/{uuid}/audit).
export function RefundAuditTab({ refundId }: { refundId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['refund-audit', refundId],
    queryFn: () => refundService.getAudit(refundId!),
    enabled: Boolean(refundId),
  });

  if (!refundId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the refund.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

