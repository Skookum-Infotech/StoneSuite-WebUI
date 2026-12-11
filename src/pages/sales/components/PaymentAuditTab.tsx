import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { paymentService } from '@/services/paymentService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors InvoiceAuditTab, but reads from paymentService.getAudit
// (/api/tenant/payments/{uuid}/audit).
export function PaymentAuditTab({ paymentId }: { paymentId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['payment-audit', paymentId],
    queryFn: () => paymentService.getAudit(paymentId!),
    enabled: Boolean(paymentId),
  });

  if (!paymentId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the payment.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

