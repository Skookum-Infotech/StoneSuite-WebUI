import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { vendorCreditService } from '@/services/vendorCreditService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors VendorPaymentAuditTab, reading from vendorCreditService.getAudit
// (/api/tenant/vendor-credits/{uuid}/audit).
export function VendorCreditAuditTab({ vendorCreditId }: { vendorCreditId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['vendor-credit-audit', vendorCreditId],
    queryFn: () => vendorCreditService.getAudit(vendorCreditId!),
    enabled: Boolean(vendorCreditId),
  });

  if (!vendorCreditId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the vendor credit.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

