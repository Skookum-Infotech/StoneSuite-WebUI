import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { expenseService } from '@/services/expenseService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors RequisitionAuditTab, reading from expenseService.getAudit
// (/api/tenant/expenses/{uuid}/audit).
export function ExpenseAuditTab({ expenseId }: { expenseId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['expense-audit', expenseId],
    queryFn: () => expenseService.getAudit(expenseId!),
    enabled: Boolean(expenseId),
  });

  if (!expenseId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the expense claim.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

