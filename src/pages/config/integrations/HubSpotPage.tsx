import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { HUBSPOT_STATUS_KEY } from '@/lib/hubspotQuery';
import { hubspotService } from '@/services/hubspotService';
import { DisconnectHubSpotDialog } from './DisconnectHubSpotDialog';
import { ConnectionLostNotice } from './ConnectionLostNotice';
import { ProviderUnavailableNotice } from './ProviderUnavailableNotice';
import { HubSpotActivityList } from './HubSpotActivityList';
import { HubSpotConnectionCard } from './HubSpotConnectionCard';
import { HubSpotSyncPanel } from './HubSpotSyncPanel';
import { INTEGRATIONS_PATH } from './integrationsCatalog';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const HUBSPOT_LOGO = '/integrations/hubspot.svg';

/**
 * HubSpot, opened from the Integrations hub. Connected: the connection card;
 * otherwise one card to connect. The route stays /config/integrations/hubspot —
 * the redirect URL registered in the HubSpot app points at its /callback child.
 */
export default function HubSpotPage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission('integration', 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: HUBSPOT_STATUS_KEY, queryFn: hubspotService.getStatus });

  const connect = useMutation({
    mutationFn: hubspotService.connect,
    // Hand the browser to HubSpot; it comes back to /config/integrations/hubspot/callback.
    onSuccess: (authUrl) => window.location.assign(authUrl),
  });

  const disconnect = useMutation({
    mutationFn: hubspotService.disconnect,
    onSuccess: (revoked) => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: HUBSPOT_STATUS_KEY });
      toast.success(
        revoked
          ? 'HubSpot disconnected.'
          : 'HubSpot disconnected here. Access could not be revoked at HubSpot — remove StoneSuite from your HubSpot connected apps.',
      );
    },
  });

  const check = useMutation({
    mutationFn: hubspotService.check,
    onSuccess: () => toast.success('HubSpot answered: the connection is working.'),
    // A refused check marks the connection lost; a working one clears the mark.
    onSettled: () => void qc.invalidateQueries({ queryKey: HUBSPOT_STATUS_KEY }),
  });

  const status = statusQ.data;
  const actionError = [connect.error, disconnect.error, check.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={HUBSPOT_LOGO} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="HubSpot"
            subtitle="Connect your HubSpot account to keep leads, prospects and customers in step with StoneSuite."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading HubSpot connection…" />
      ) : statusQ.error ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the HubSpot connection.')}</ErrorNote>
      ) : status && !status.configured ? (
        <ErrorNote role="status">
          HubSpot is not set up on this server yet. Ask your StoneSuite administrator to add the HubSpot app
          credentials.
        </ErrorNote>
      ) : status?.connected ? (
        <div className="grid max-w-5xl gap-6">
          {status.appRefusedAt && <ProviderUnavailableNotice appName="HubSpot" since={status.appRefusedAt} />}
          {!status.appRefusedAt && status.lostAt && (
            <ConnectionLostNotice
              appName="HubSpot"
              lostAt={status.lostAt}
              canConfigure={canConfigure}
              reconnecting={connect.isPending}
              onReconnect={() => connect.mutate()}
            />
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <HubSpotConnectionCard
              status={status}
              canConfigure={canConfigure}
              checking={check.isPending}
              onCheck={() => check.mutate()}
              onDisconnect={() => setConfirming(true)}
            />
            <HubSpotSyncPanel status={status} canConfigure={canConfigure} />
          </div>
          <HubSpotActivityList hubId={status.hubId} />
        </div>
      ) : (
        <section aria-label="Connect HubSpot" className={`${CARD} max-w-3xl`}>
          <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Not connected</h2>
          <p className="mt-1 text-xs text-stone-500">
            Connecting authorizes StoneSuite to read and write contacts and companies in one HubSpot account. You will
            be sent to HubSpot to sign in and choose the account, then brought back here.
          </p>
          {canConfigure ? (
            <button
              type="button"
              onClick={() => connect.mutate()}
              disabled={connect.isPending}
              aria-label="Connect to HubSpot"
              className="mt-4 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {connect.isPending ? 'Redirecting…' : 'Connect to HubSpot'}
            </button>
          ) : (
            <div className="mt-3">
              <ErrorNote role="status">
                You don&apos;t have permission to connect HubSpot — it requires Integration Configure access.
              </ErrorNote>
            </div>
          )}
        </section>
      )}

      {Boolean(actionError) && (
        <div className="mt-4">
          <ErrorNote>{apiErrorMessage(actionError, 'The HubSpot request failed.')}</ErrorNote>
        </div>
      )}

      {confirming && (
        <DisconnectHubSpotDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
