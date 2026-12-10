import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { invoiceService } from '@/services/invoiceService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors SalesOrderAuditTab, but reads from invoiceService.getAudit
// (/api/tenant/invoices/{uuid}/audit) rather than the generic CRM audit
// endpoint or the Sales Order one.
export function InvoiceAuditTab({ invoiceId }: { invoiceId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['invoice-audit', invoiceId],
    queryFn: () => invoiceService.getAudit(invoiceId!),
    enabled: Boolean(invoiceId),
  });

  if (!invoiceId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the invoice.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

