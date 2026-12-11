import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/tenant/ui';
import { journalEntryService } from '@/services/journalEntryService';
import { RecordAuditTable } from '@/components/tenant/RecordAuditTable';

// Mirrors ItemReceiptAuditTab, reading from journalEntryService.getAudit
// (/api/tenant/finance/cash-transfers/{uuid}/audit).
export function JournalEntryAuditTab({ journalEntryId }: { journalEntryId?: string }) {
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ['journal-entry-audit', journalEntryId],
    queryFn: () => journalEntryService.getAudit(journalEntryId!),
    enabled: Boolean(journalEntryId),
  });

  if (!journalEntryId) {
    return <p className="py-12 text-center text-sm text-stone-500">Audit trail will be available after saving the journal entry.</p>;
  }
  if (isLoading) return <div className="py-6 flex justify-center"><Spinner label="Loading audit trail…" /></div>;
  if (error) return <p className="py-6 text-center text-xs text-destructive/70 italic">Failed to load audit trail.</p>;
  if (entries.length === 0) return <p className="py-6 text-center text-xs text-stone-500 italic">No audit events recorded yet.</p>;

  return <RecordAuditTable entries={entries} />;
}

