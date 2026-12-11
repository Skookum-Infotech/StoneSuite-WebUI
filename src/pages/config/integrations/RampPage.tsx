import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { RAMP_RECORD_STATUS_KEY, RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import { DisconnectRampDialog } from './DisconnectRampDialog';
import { ConnectionLostNotice } from './ConnectionLostNotice';
import { ProviderUnavailableNotice } from './ProviderUnavailableNotice';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from './integrationsCatalog';
import { RampActivityList } from './RampActivityList';
import { RampConnectionCard } from './RampConnectionCard';
import { RampSyncPanel } from './RampSyncPanel';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const RAMP_LOGO = '/integrations/ramp.svg';

/**
 * Ramp, opened from the Integrations hub. Connected: the connection, sync and activity
 * cards; otherwise one card to connect. The redirect URI registered on the Ramp app
 * points at this route's /callback child.
 */
export default function RampPage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: RAMP_STATUS_KEY, queryFn: rampService.getStatus });

  const connect = useMutation({
    mutationFn: rampService.connect,
    // Hand the browser to Ramp; it comes back to /config/integrations/ramp/callback.
    onSuccess: (authUrl) => window.location.assign(authUrl),
  });

  const disconnect = useMutation({
    mutationFn: rampService.disconnect,
    onSuccess: (revoked) => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: RAMP_STATUS_KEY });
      void qc.invalidateQueries({ queryKey: RAMP_RECORD_STATUS_KEY });
      toast.success(
        revoked
          ? 'Ramp disconnected.'
          : "Ramp disconnected here. Access could not be revoked at Ramp — remove StoneSuite from the app's access in Ramp.",
      );
    },
  });

  const check = useMutation({
    mutationFn: rampService.check,
    onSuccess: () => toast.success('Ramp answered: the connection is working.'),
    // A refused check marks the connection lost; a working one clears the mark.
    onSettled: () => void qc.invalidateQueries({ queryKey: RAMP_STATUS_KEY }),
  });

  const status = statusQ.data;
  const actionError = [connect.error, disconnect.error, check.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={RAMP_LOGO} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Ramp"
            subtitle="Connect Ramp Accounts Payable to keep vendors, bills and payments in step with Purchases."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading Ramp connection…" />
      ) : statusQ.error ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the Ramp connection.')}</ErrorNote>
      ) : status && !status.configured ? (
        <ErrorNote role="status">
          Ramp is not set up on this server yet. Ask your StoneSuite administrator to add the Ramp app credentials.
        </ErrorNote>
      ) : status?.connected ? (
        <div className="grid max-w-5xl gap-6">
          {status.appRefusedAt && <ProviderUnavailableNotice appName="Ramp" since={status.appRefusedAt} />}
          {!status.appRefusedAt && status.lostAt && (
            <ConnectionLostNotice
              appName="Ramp"
              lostAt={status.lostAt}
              canConfigure={canConfigure}
              reconnecting={connect.isPending}
              onReconnect={() => connect.mutate()}
            />
          )}
          <RampConnectionCard
            status={status}
            canConfigure={canConfigure}
            checking={check.isPending}
            onCheck={() => check.mutate()}
            onDisconnect={() => setConfirming(true)}
          />
          <RampSyncPanel status={status} canConfigure={canConfigure} />
          <RampActivityList />
        </div>
      ) : (
        <section aria-label="Connect Ramp" className={`${CARD} max-w-3xl`}>
          <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Not connected</h2>
          <p className="mt-1 text-xs text-stone-500">
            Connecting authorizes StoneSuite to read and write vendors and bills in one Ramp business. You will be sent to
            Ramp to sign in and approve access, then brought back here.
          </p>
          {canConfigure ? (
            <button
              type="button"
              onClick={() => connect.mutate()}
              disabled={connect.isPending}
              aria-label="Connect to Ramp"
              className="mt-4 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {connect.isPending ? 'Redirecting…' : 'Connect to Ramp'}
            </button>
          ) : (
            <div className="mt-3">
              <ErrorNote role="status">
                You don&apos;t have permission to connect Ramp — it requires Integration Configure access.
              </ErrorNote>
            </div>
          )}
        </section>
      )}

      {Boolean(actionError) && (
        <div className="mt-4">
          <ErrorNote>{apiErrorMessage(actionError, 'The Ramp request failed.')}</ErrorNote>
        </div>
      )}

      {confirming && (
        <DisconnectRampDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
