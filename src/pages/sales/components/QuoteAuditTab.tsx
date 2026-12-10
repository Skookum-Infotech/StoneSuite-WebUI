import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { quoteService } from '@/services/quoteService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors EstimateAuditTab, but reads from quoteService.getAudit
// (/api/tenant/quotes/{uuid}/audit).
export function QuoteAuditTab({ quoteId }: { quoteId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['quote-audit', quoteId],
    queryFn: () => quoteService.getAudit(quoteId!),
    enabled: Boolean(quoteId),
  });

  if (!quoteId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the quote.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

