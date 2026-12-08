import { Link } from 'react-router-dom';
import { CircleCheck, CircleDashed, ExternalLink, Loader2, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useRampRecordStatus } from '@/hooks/useRampRecordStatus';
import { useRampRecordSync } from '@/hooks/useRampRecordSync';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { describeRampRecord, explainRampRecord, rampPageUrl, type RampRecordTone } from '@/lib/rampQuery';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from '@/pages/config/integrations/integrationsCatalog';
import type { RampRecordEntity, RampRecordStatus } from '@/types/ramp';

const TONE_CLASSES: Record<RampRecordTone, string> = {
  ok: 'border-lime-300 bg-lime-50 text-lime-800 hover:bg-lime-100',
  bad: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  idle: 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100',
};

const TONE_ICONS: Record<RampRecordTone, LucideIcon> = {
  ok: CircleCheck,
  bad: TriangleAlert,
  idle: CircleDashed,
};

const RAMP_PAGE = `${INTEGRATIONS_PATH}/ramp`;
const LINK_CLASS = 'inline-flex items-center gap-1 text-xs font-medium text-brand-dark underline-offset-2 hover:underline';

interface SyncDetailProps {
  entityType: RampRecordEntity;
  record: RampRecordStatus;
}

/** The popover body: what the state means, and what can be done about it. */
function SyncDetail({ entityType, record }: SyncDetailProps) {
  const { hasPermission } = useUserPermissions();
  const sync = useRampRecordSync(entityType, record.id);
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const showActivity = record.state !== 'synced' && hasPermission(INTEGRATION_RESOURCE, 'read');
  const url = rampPageUrl(record.url);
  const action = record.state === 'not_synced' ? 'Send to Ramp' : 'Sync with Ramp';

  return (
    <div className="w-72 space-y-2 text-xs text-stone-700">
      <p className={record.state === 'failed' ? 'font-semibold text-red-700' : undefined}>
        {explainRampRecord(entityType, record)}
      </p>
      {record.message && <p className="break-words text-stone-600">{record.message}</p>}

      {record.lastSyncedAt && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-stone-100 pt-2">
          <dt className="text-stone-500">Last synced</dt>
          <dd>{new Date(record.lastSyncedAt).toLocaleString()}</dd>
        </dl>
      )}

      {(canConfigure || url || showActivity) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-stone-100 pt-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => sync.mutate()}
              disabled={sync.isPending}
              aria-label={`${action} now`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-brand-dark disabled:opacity-50"
            >
              {sync.isPending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden="true" />
              )}
              {sync.isPending ? 'Syncing…' : action}
            </button>
          )}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open in Ramp (new tab)" className={LINK_CLASS}>
              Open in Ramp
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
          {showActivity && (
            <Link to={RAMP_PAGE} aria-label="Open Ramp activity" className={LINK_CLASS}>
              View activity
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

interface RampSyncBadgeProps {
  entityType: RampRecordEntity;
  recordId: string;
}

/**
 * A small chip for a vendor or vendor bill page header saying where the record stands
 * with Ramp. It shows nothing while Ramp is not connected (or the lookup fails), so
 * tenants without the integration never see it.
 */
export function RampSyncBadge({ entityType, recordId }: RampSyncBadgeProps) {
  const { data: record, refetch } = useRampRecordStatus(entityType, recordId);
  if (!record) return null;

  const { label, tone } = describeRampRecord(record);
  const Icon = TONE_ICONS[tone];
  return (
    <Popover onOpenChange={(open) => open && void refetch()}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Ramp sync status: ${label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold transition-colors ${TONE_CLASSES[tone]}`}
        >
          <Icon className="size-3" aria-hidden="true" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <SyncDetail entityType={entityType} record={record} />
      </PopoverContent>
    </Popover>
  );
}
