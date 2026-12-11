import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { estimateService } from '@/services/estimateService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors InvoiceAuditTab, but reads from estimateService.getAudit
// (/api/tenant/estimates/{uuid}/audit) rather than the generic CRM audit
// endpoint or the Invoice one.
export function EstimateAuditTab({ estimateId }: { estimateId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['estimate-audit', estimateId],
    queryFn: () => estimateService.getAudit(estimateId!),
    enabled: Boolean(estimateId),
  });

  if (!estimateId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the estimate.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

