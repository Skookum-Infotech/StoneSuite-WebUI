import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { vendorService } from '@/services/vendorService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors SalesOrderAuditTab, but reads from vendorService.getAudit
// (/api/tenant/vendors/{uuid}/audit) rather than the sales-order equivalent.
export function VendorAuditTab({ vendorId }: { vendorId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['vendor-audit', vendorId],
    queryFn: () => vendorService.getAudit(vendorId!),
    enabled: Boolean(vendorId),
  });

  if (!vendorId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the vendor.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

