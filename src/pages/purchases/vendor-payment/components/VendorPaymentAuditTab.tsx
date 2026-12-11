import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { vendorPaymentService } from '@/services/vendorPaymentService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors VendorBillAuditTab, reading from vendorPaymentService.getAudit
// (/api/tenant/vendor-payments/{uuid}/audit).
export function VendorPaymentAuditTab({ vendorPaymentId }: { vendorPaymentId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['vendor-payment-audit', vendorPaymentId],
    queryFn: () => vendorPaymentService.getAudit(vendorPaymentId!),
    enabled: Boolean(vendorPaymentId),
  });

  if (!vendorPaymentId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the vendor payment.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

