import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { toast } from 'sonner';
import { auditService } from '@/services/auditService';
import { userService } from '@/services/tenantServices';
import { apiErrorMessage } from '@/api/tenantClient';
import { buildAuditParams } from '@/lib/auditLog';
import { downloadAuditCsv } from '@/lib/auditCsv';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EMPTY_AUDIT_FILTERS, type AuditFilters } from '@/types/audit';
import { AuditToolbar } from './components/AuditToolbar';
import type { AuditDownloadFormat } from './components/AuditDownloadMenu';
import { AuditFiltersBar } from './components/AuditFiltersBar';
import { AuditTable } from './components/AuditTable';
import { AuditPagination } from './components/AuditPagination';

const SEARCH_DEBOUNCE_MS = 300;

export default function AuditLogPage() {
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);

  // Cursor-stack pagination: `cursor` is what's sent with the current request
  // ('' = first page), `prevCursors` walks back. Cursors are only ever stored
  // and replayed, never constructed or decoded client-side.
  const [cursor, setCursor] = useState('');
  const [prevCursors, setPrevCursors] = useState<string[]>([]);

  function updateFilters(patch: Partial<AuditFilters>) {
    setFilters((f) => ({ ...f, ...patch }));
    setCursor('');
    setPrevCursors([]);
  }

  const search = useDebouncedValue(filters.search, SEARCH_DEBOUNCE_MS);
  const applied = useMemo(() => ({ ...filters, search }), [filters, search]);
  const params = useMemo(() => buildAuditParams(applied, cursor), [applied, cursor]);

  const auditQ = useQuery({
    queryKey: ['audit', params],
    queryFn: () => auditService.list(params),
    placeholderData: keepPreviousData,
  });

  // The User filter's choices. audit:read does not imply user:read, so
  // this can fail for some callers; the filter is then empty.
  const usersQ = useQuery({
    queryKey: ['users'],
    queryFn: userService.listUsers,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const actorOptions = useMemo(
    () => (usersQ.data ?? []).map((u) => ({ id: u.id, label: u.email })),
    [usersQ.data],
  );

  const download = useMutation({
    mutationFn: async (format: AuditDownloadFormat) => {
      // `filters`, not `applied`: a search typed a moment ago must count.
      if (format === 'csv') {
        await downloadAuditCsv(filters);
        return;
      }
      // Loaded on demand: the PDF library is large.
      const { downloadAuditPdf } = await import('@/lib/auditPdfExport');
      await downloadAuditPdf(filters, actorOptions.find((u) => u.id === filters.actor)?.label ?? '');
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Failed to download the audit log.')),
  });

  const entries = auditQ.data?.entries ?? [];

  function changePage(direction: 'next' | 'prev') {
    if (direction === 'next') {
      const next = auditQ.data?.nextCursor;
      if (!next) return;
      setPrevCursors((p) => [...p, cursor]);
      setCursor(next);
      return;
    }
    setCursor(prevCursors[prevCursors.length - 1] ?? '');
    setPrevCursors((p) => p.slice(0, -1));
  }

  return (
    <div className="p-4 sm:p-6 3xl:p-10 4xl:p-14 flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent ring-1 ring-accent-foreground/10 shrink-0">
          <ScrollText className="size-5 text-accent-foreground" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-900">Audit Log</h1>
          <p className="text-sm text-stone-500">A complete, trusted record of every action in your workspace.</p>
        </div>
      </div>

      <div className="mt-5 flex flex-1 flex-col gap-3 min-h-0 border-t border-stone-100 pt-4">
        <AuditToolbar
          search={filters.search}
          onSearch={(value) => updateFilters({ search: value })}
          onRefresh={() => void auditQ.refetch()}
          onDownload={(format) => download.mutate(format)}
          busy={{ refreshing: auditQ.isFetching, downloading: download.isPending }}
        />
        <AuditFiltersBar
          filters={filters}
          actorOptions={actorOptions}
          onChange={updateFilters}
          onClear={() => updateFilters(EMPTY_AUDIT_FILTERS)}
        />

        {auditQ.isError && (
          <p role="alert" className="text-xs text-red-500">
            {apiErrorMessage(auditQ.error, 'Failed to load the audit log.')}
          </p>
        )}

        <AuditTable entries={entries} isLoading={auditQ.isLoading} />

        {entries.length > 0 && (
          <AuditPagination
            shown={entries.length}
            total={auditQ.data?.total ?? entries.length}
            hasNext={Boolean(auditQ.data?.nextCursor)}
            hasPrev={prevCursors.length > 0}
            onPage={changePage}
          />
        )}
      </div>
    </div>
  );
}
