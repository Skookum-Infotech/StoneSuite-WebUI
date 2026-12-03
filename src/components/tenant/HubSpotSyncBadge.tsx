import { Link } from 'react-router-dom';
import { CircleCheck, CircleDashed, ExternalLink, Loader2, Send, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useHubSpotRecordStatus } from '@/hooks/useHubSpotRecordStatus';
import { useHubSpotRecordSync } from '@/hooks/useHubSpotRecordSync';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { describeHubSpotRecord, hubspotRecordUrl, type HubSpotRecordTone } from '@/lib/hubspotQuery';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from '@/pages/config/integrations/integrationsCatalog';
import type { HubSpotRecordEntity, HubSpotRecordStatus } from '@/types/hubspot';

const TONE_CLASSES: Record<HubSpotRecordTone, string> = {
  ok: 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100',
  bad: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  idle: 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100',
};

const TONE_ICONS: Record<HubSpotRecordTone, LucideIcon> = {
  ok: CircleCheck,
  bad: TriangleAlert,
  idle: CircleDashed,
};

const HUBSPOT_PAGE = `${INTEGRATIONS_PATH}/hubspot`;
const LINK_CLASS = 'inline-flex items-center gap-1 text-xs font-medium text-brand-dark underline-offset-2 hover:underline';

interface SyncDetailProps {
  record: HubSpotRecordStatus;
  hubId?: number;
}

/** The popover body: what the state means, and what can be done about it. */
function SyncDetail({ record, hubId }: SyncDetailProps) {
  const { hasPermission } = useUserPermissions();
  const send = useHubSpotRecordSync(record.id);
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const showActivity = record.state !== 'synced' && hasPermission(INTEGRATION_RESOURCE, 'read');
  const contactUrl = hubspotRecordUrl(hubId, 'contact', record.contactId);

  return (
    <div className="w-72 space-y-2 text-xs text-stone-700">
      {record.state === 'synced' && <p>This record is linked to a HubSpot contact.</p>}
      {record.state === 'not_synced' && (
        <p>This record has not been sent to HubSpot yet. It needs an email or a name to become a contact there.</p>
      )}
      {record.state === 'failed' && (
        <>
          <p className="font-semibold text-red-700">The last sync of this record did not go through.</p>
          {record.message && <p className="break-words text-stone-600">{record.message}</p>}
        </>
      )}

      {record.lastSyncedAt && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-stone-100 pt-2">
          <dt className="text-stone-500">Last synced</dt>
          <dd>{new Date(record.lastSyncedAt).toLocaleString()}</dd>
        </dl>
      )}

      {(canConfigure || contactUrl || showActivity) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-stone-100 pt-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => send.mutate()}
              disabled={send.isPending}
              aria-label="Send this record to HubSpot now"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-brand-dark disabled:opacity-50"
            >
              {send.isPending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-3.5" aria-hidden="true" />
              )}
              {send.isPending ? 'Sending…' : 'Send to HubSpot'}
            </button>
          )}
          {contactUrl && (
            <a
              href={contactUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open this contact in HubSpot (new tab)"
              className={LINK_CLASS}
            >
              Open contact
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
          {showActivity && (
            <Link to={HUBSPOT_PAGE} aria-label="Open HubSpot activity" className={LINK_CLASS}>
              View activity
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

interface HubSpotSyncBadgeProps {
  entityType: HubSpotRecordEntity;
  recordId: string;
}

/**
 * A small chip for a lead, prospect or customer page header saying whether the record
 * is in step with HubSpot. It shows nothing while HubSpot is not connected (or the
 * lookup fails), so tenants without the integration never see it. The label names
 * HubSpot because a customer can carry the QuickBooks badge beside it.
 */
export function HubSpotSyncBadge({ entityType, recordId }: HubSpotSyncBadgeProps) {
  const { data, refetch } = useHubSpotRecordStatus(entityType, recordId);
  if (!data) return null;

  const { label, tone } = describeHubSpotRecord(data.record);
  const Icon = TONE_ICONS[tone];
  return (
    <Popover onOpenChange={(open) => open && void refetch()}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`HubSpot sync status: ${label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold transition-colors ${TONE_CLASSES[tone]}`}
        >
          <Icon className="size-3" aria-hidden="true" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <SyncDetail record={data.record} hubId={data.hubId} />
      </PopoverContent>
    </Popover>
  );
}
