import { AlertTriangle } from 'lucide-react';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface ConnectionLostNoticeProps {
  /** The integration's display name, e.g. "HubSpot". */
  appName: string;
  /** When the provider first refused the connection (the status's `lostAt`). */
  lostAt: string;
  canConfigure: boolean;
  reconnecting: boolean;
  onReconnect: () => void;
}

/**
 * Shown on an integration's page when the provider stopped accepting StoneSuite,
 * usually because someone removed it from the provider's connected apps. The
 * server still holds the connection, so the page would otherwise look connected
 * while nothing syncs.
 */
export function ConnectionLostNotice({ appName, lostAt, canConfigure, reconnecting, onReconnect }: ConnectionLostNoticeProps) {
  return (
    <section
      role="alert"
      aria-label={`${appName} connection lost`}
      className="flex flex-wrap items-start gap-3 rounded-[10px] border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-red-800 dark:text-red-200">
          {appName} disconnected StoneSuite
        </h2>
        <p className="mt-1 text-xs text-red-700 dark:text-red-300">
          Since {dateFmt.format(new Date(lostAt))}, {appName} no longer accepts StoneSuite&apos;s connection. It was most
          likely removed from {appName}&apos;s connected apps, or the access expired. Nothing syncs with {appName} until
          it is reconnected.
          {!canConfigure && ' Ask someone with Integration Configure access to reconnect it.'}
        </p>
      </div>
      {canConfigure && (
        <button
          type="button"
          onClick={onReconnect}
          disabled={reconnecting}
          aria-label={`Reconnect ${appName}`}
          className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
        >
          {reconnecting ? 'Redirecting…' : `Reconnect ${appName}`}
        </button>
      )}
    </section>
  );
}
