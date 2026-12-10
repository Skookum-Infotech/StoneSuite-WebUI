import type { HubSpotStatus } from '@/types/hubspot';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function formatDate(iso?: string): string {
  return iso ? dateFmt.format(new Date(iso)) : '—';
}

interface HubSpotConnectionCardProps {
  status: HubSpotStatus;
  canConfigure: boolean;
  checking: boolean;
  onCheck: () => void;
  onDisconnect: () => void;
}

/** The connected HubSpot account's details and the connection's own actions. */
export function HubSpotConnectionCard({
  status,
  canConfigure,
  checking,
  onCheck,
  onDisconnect,
}: HubSpotConnectionCardProps) {
  return (
    <section
      aria-label="HubSpot connection"
      className="flex h-full flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Connection</h2>
      <dl className="mt-4 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-y-2 text-sm">
        <dt className="text-stone-500">Account</dt>
        <dd className="break-words font-semibold text-stone-900 dark:text-white">{status.hubDomain || (status.hubId ? `HubSpot account ${status.hubId}` : '—')}</dd>
        <dt className="text-stone-500">Account ID</dt>
        <dd className="break-all text-stone-900 dark:text-white">{status.hubId ?? '—'}</dd>
        <dt className="text-stone-500">Connected</dt>
        <dd className="break-words text-stone-900 dark:text-white">
          {formatDate(status.connectedAt)}
          {status.connectedBy ? ` by ${status.connectedBy}` : ''}
        </dd>
        <dt className="text-stone-500">Permissions</dt>
        <dd className="text-stone-900 dark:text-white">
          {status.scopes?.length ? `${status.scopes.length} granted` : '—'}
        </dd>
      </dl>
      <p className="mt-4 text-xs text-stone-500">
        {status.autoSync
          ? 'The connection is ready, and leads, prospects and customers sync with HubSpot automatically.'
          : 'The connection is ready. Automatic sync is off, so records go to HubSpot when someone presses Sync now.'}
      </p>
      {canConfigure && (
        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <button
            type="button"
            onClick={onCheck}
            disabled={checking}
            aria-label="Check HubSpot connection"
            className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {checking ? 'Checking…' : 'Check connection'}
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            aria-label="Disconnect HubSpot"
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
          >
            Disconnect
          </button>
        </div>
      )}
    </section>
  );
}
