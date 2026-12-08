import type { RampStatus } from '@/types/ramp';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function formatDate(iso?: string): string {
  return iso ? dateFmt.format(new Date(iso)) : '—';
}

function connectionDetails(status: RampStatus): { label: string; value: string }[] {
  const by = status.connectedBy ? ` by ${status.connectedBy}` : '';
  return [
    { label: 'Business', value: status.businessName || status.businessId || '—' },
    { label: 'Entity', value: status.entityName || '—' },
    // Ramp's environment names are lower case on the wire.
    { label: 'Environment', value: status.environment ? status.environment.replace(/^./, (c) => c.toUpperCase()) : '—' },
    { label: 'Connected', value: `${formatDate(status.connectedAt)}${by}` },
    { label: 'Permissions', value: status.scopes?.length ? `${status.scopes.length} granted` : '—' },
  ];
}

interface RampConnectionCardProps {
  status: RampStatus;
  canConfigure: boolean;
  checking: boolean;
  onCheck: () => void;
  onDisconnect: () => void;
}

/** The connected Ramp business's details and the connection's own actions, as a short strip. */
export function RampConnectionCard({ status, canConfigure, checking, onCheck, onDisconnect }: RampConnectionCardProps) {
  return (
    <section
      aria-label="Ramp connection"
      className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Connection</h2>
        {canConfigure && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCheck}
              disabled={checking}
              aria-label="Check Ramp connection"
              className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {checking ? 'Checking…' : 'Check connection'}
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              aria-label="Disconnect Ramp"
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
        {connectionDetails(status).map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-stone-500">{label}</dt>
            <dd className="mt-0.5 break-words text-sm font-medium text-stone-900 dark:text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
