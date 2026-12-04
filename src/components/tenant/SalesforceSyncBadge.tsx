import { Link } from 'react-router-dom';
import { CircleCheck, CircleDashed, ExternalLink, Loader2, Send, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSalesforceRecordStatus } from '@/hooks/useSalesforceRecordStatus';
import { useSalesforceRecordSync } from '@/hooks/useSalesforceRecordSync';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { describeSalesforceRecord, salesforceRecordLinks, type SalesforceRecordTone } from '@/lib/salesforceQuery';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from '@/pages/config/integrations/integrationsCatalog';
import type { SalesforceRecordEntity, SalesforceRecordStatus } from '@/types/salesforce';

const TONE_CLASSES: Record<SalesforceRecordTone, string> = {
  ok: 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100',
  bad: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  idle: 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100',
};

const TONE_ICONS: Record<SalesforceRecordTone, LucideIcon> = {
  ok: CircleCheck,
  bad: TriangleAlert,
  idle: CircleDashed,
};

const SALESFORCE_PAGE = `${INTEGRATIONS_PATH}/salesforce`;
const LINK_CLASS = 'inline-flex items-center gap-1 text-xs font-medium text-brand-dark underline-offset-2 hover:underline';

interface SyncDetailProps {
  record: SalesforceRecordStatus;
  instanceUrl?: string;
}

/** The popover body: what the state means, and what can be done about it. */
function SyncDetail({ record, instanceUrl }: SyncDetailProps) {
  const { hasPermission } = useUserPermissions();
  const send = useSalesforceRecordSync(record.id);
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const showActivity = record.state !== 'synced' && hasPermission(INTEGRATION_RESOURCE, 'read');
  const links = salesforceRecordLinks(instanceUrl, record);

  return (
    <div className="w-72 space-y-2 text-xs text-stone-700">
      {record.state === 'synced' && (
        <p>
          {record.leadId
            ? 'This record is linked to a Salesforce Lead.'
            : 'This record is linked to its Account and Contact in Salesforce.'}
        </p>
      )}
      {record.state === 'not_synced' && (
        <p>This record has not been sent to Salesforce yet. It needs an email or a name to be added there.</p>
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

      {(canConfigure || links.length > 0 || showActivity) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-stone-100 pt-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => send.mutate()}
              disabled={send.isPending}
              aria-label="Send this record to Salesforce now"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-brand-dark disabled:opacity-50"
            >
              {send.isPending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-3.5" aria-hidden="true" />
              )}
              {send.isPending ? 'Sending…' : 'Send to Salesforce'}
            </button>
          )}
          {links.map(({ objectType, url }) => (
            <a
              key={objectType}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open this ${objectType} in Salesforce (new tab)`}
              className={LINK_CLASS}
            >
              Open {objectType}
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          ))}
          {showActivity && (
            <Link to={SALESFORCE_PAGE} aria-label="Open Salesforce activity" className={LINK_CLASS}>
              View activity
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

interface SalesforceSyncBadgeProps {
  entityType: SalesforceRecordEntity;
  recordId: string;
}

/**
 * A small chip for a lead, prospect or customer page header saying whether the record
 * is in step with Salesforce. It shows nothing while Salesforce is not connected (or the
 * lookup fails), so tenants without the integration never see it. The label names
 * Salesforce because the HubSpot and QuickBooks badges can sit beside it.
 */
export function SalesforceSyncBadge({ entityType, recordId }: SalesforceSyncBadgeProps) {
  const { data, refetch } = useSalesforceRecordStatus(entityType, recordId);
  if (!data) return null;

  const { label, tone } = describeSalesforceRecord(data.record);
  const Icon = TONE_ICONS[tone];
  return (
    <Popover onOpenChange={(open) => open && void refetch()}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Salesforce sync status: ${label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold transition-colors ${TONE_CLASSES[tone]}`}
        >
          <Icon className="size-3" aria-hidden="true" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <SyncDetail record={data.record} instanceUrl={data.instanceUrl} />
      </PopoverContent>
    </Popover>
  );
}
