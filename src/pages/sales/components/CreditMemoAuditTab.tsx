import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { creditMemoService } from '@/services/creditMemoService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors InvoiceAuditTab, but reads from creditMemoService.getAudit
// (/api/tenant/credit-memos/{uuid}/audit).
export function CreditMemoAuditTab({ creditMemoId }: { creditMemoId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['credit-memo-audit', creditMemoId],
    queryFn: () => creditMemoService.getAudit(creditMemoId!),
    enabled: Boolean(creditMemoId),
  });

  if (!creditMemoId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the credit memo.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

