import { Link } from 'react-router-dom';
import { CircleCheck, CircleDashed, Loader2, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useQuickBooksRecordStatus } from '@/hooks/useQuickBooksRecordStatus';
import { useQuickBooksRecordSync } from '@/hooks/useQuickBooksRecordSync';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { INTEGRATION_RESOURCE, INTEGRATIONS } from '@/pages/config/integrations/integrationsCatalog';
import { describeRecordSync, entityLabel, type RecordSyncTone } from '@/lib/quickbooksQuery';
import type { QuickBooksRecordEntity, QuickBooksRecordStatus } from '@/types/quickbooks';

const TONE_CLASSES: Record<RecordSyncTone, string> = {
  ok: 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100',
  bad: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  idle: 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100',
};

const TONE_ICONS: Record<RecordSyncTone, LucideIcon> = {
  ok: CircleCheck,
  bad: TriangleAlert,
  idle: CircleDashed,
};

const QUICKBOOKS_PAGE = INTEGRATIONS[0].to;

interface SyncDetailProps {
  record: QuickBooksRecordStatus;
  entityType: QuickBooksRecordEntity;
  recordId: string;
}

/** The popover body: what the state means, and what can be done about it. */
function SyncDetail({ record, entityType, recordId }: SyncDetailProps) {
  const { hasPermission } = useUserPermissions();
  const sync = useQuickBooksRecordSync(entityType, recordId);
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const canRead = hasPermission(INTEGRATION_RESOURCE, 'read');
  const noun = entityLabel(entityType).toLowerCase();

  return (
    <div className="w-72 space-y-2 text-xs text-stone-700">
      {record.state === 'synced' && (
        <p>This record is linked to QuickBooks. Changes made here or in QuickBooks are picked up automatically.</p>
      )}
      {record.state === 'not_synced' && (
        <p>
          This record has not been sent to QuickBooks yet. It goes across on the next sync, or now with Sync this
          record, together with anything it needs that QuickBooks does not have yet.
        </p>
      )}
      {record.state === 'failed' && (
        <>
          <p className="font-semibold text-red-700">The last sync of this record did not go through.</p>
          {record.message && <p className="break-words text-stone-600">{record.message}</p>}
          <p>Fix what it says, then sync this record again. Other {noun} are not held up.</p>
        </>
      )}

      {(record.lastSyncedAt || record.qboId) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-stone-100 pt-2">
          {record.lastSyncedAt && (
            <>
              <dt className="text-stone-500">Last synced</dt>
              <dd>{new Date(record.lastSyncedAt).toLocaleString()}</dd>
            </>
          )}
          {record.qboId && (
            <>
              <dt className="text-stone-500">QuickBooks ID</dt>
              <dd className="font-mono">{record.qboId}</dd>
            </>
          )}
        </dl>
      )}

      {(canConfigure || (record.state !== 'synced' && canRead)) && (
        <div className="flex items-center gap-2 border-t border-stone-100 pt-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => sync.mutate()}
              disabled={sync.isPending}
              aria-label="Sync this record with QuickBooks now"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-brand-dark disabled:opacity-50"
            >
              {sync.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              {sync.isPending ? 'Syncing…' : 'Sync this record'}
            </button>
          )}
          {record.state !== 'synced' && canRead && (
            <Link
              to={QUICKBOOKS_PAGE}
              aria-label="Open QuickBooks activity"
              className="text-xs font-medium text-brand-dark underline-offset-2 hover:underline"
            >
              Open QuickBooks
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

interface QuickBooksSyncBadgeProps {
  entityType: QuickBooksRecordEntity;
  recordId: string;
}

/**
 * A small chip for a record's page header saying whether the record is in step with
 * QuickBooks. It shows nothing while QuickBooks is not connected (or the lookup fails),
 * so tenants without the integration never see it. Opening it asks the server again, so
 * the time is current, and explains a failure.
 */
export function QuickBooksSyncBadge({ entityType, recordId }: QuickBooksSyncBadgeProps) {
  const { data: record, refetch } = useQuickBooksRecordStatus(entityType, recordId);
  if (!record) return null;

  const { label, tone } = describeRecordSync(record);
  const Icon = TONE_ICONS[tone];
  return (
    <Popover onOpenChange={(open) => open && void refetch()}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`QuickBooks sync status: ${label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold transition-colors ${TONE_CLASSES[tone]}`}
        >
          <Icon className="size-3" aria-hidden="true" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <SyncDetail record={record} entityType={entityType} recordId={recordId} />
      </PopoverContent>
    </Popover>
  );
}
