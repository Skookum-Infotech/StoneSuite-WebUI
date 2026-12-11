import { CloudOff } from 'lucide-react';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface ProviderUnavailableNoticeProps {
  /** The integration's display name, e.g. "HubSpot". */
  appName: string;
  /** When the provider first refused StoneSuite's app (the status's `appRefusedAt`). */
  since: string;
}

/**
 * Shown on an integration's page when the provider refused StoneSuite's own app,
 * not this tenant's connection: the app was removed or its credentials changed on
 * StoneSuite's side. It affects every tenant, the tenant cannot fix it, and
 * reconnecting would fail, so there is no Reconnect button. It goes away by itself
 * once the provider accepts StoneSuite again.
 */
export function ProviderUnavailableNotice({ appName, since }: ProviderUnavailableNoticeProps) {
  return (
    <section
      role="status"
      aria-label={`${appName} unavailable`}
      className="flex items-start gap-3 rounded-[10px] border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
          StoneSuite can&apos;t reach {appName} right now
        </h2>
        <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
          Since {dateFmt.format(new Date(since))}, {appName} has not accepted StoneSuite. This is a problem on our side,
          not with your account: our team has been alerted. Your connection is kept, there is nothing to reconnect, and
          syncing resumes on its own once it is fixed.
        </p>
      </div>
    </section>
  );
}
