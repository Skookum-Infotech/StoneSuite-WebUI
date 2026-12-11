import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { SALESFORCE_RECORD_STATUS_KEY, SALESFORCE_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import { DisconnectSalesforceDialog } from './DisconnectSalesforceDialog';
import { ConnectionLostNotice } from './ConnectionLostNotice';
import { ProviderUnavailableNotice } from './ProviderUnavailableNotice';
import { INTEGRATIONS_PATH } from './integrationsCatalog';
import { SalesforceActivityList } from './SalesforceActivityList';
import { SalesforceConnectionCard } from './SalesforceConnectionCard';
import { SalesforceSyncPanel } from './SalesforceSyncPanel';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const SALESFORCE_LOGO = '/integrations/salesforce.svg';

/**
 * Salesforce, opened from the Integrations hub. Connected: the connection,
 * sync and activity cards; otherwise one card to connect. The route stays /config/integrations/salesforce —
 * the Callback URL registered on the External Client App points at its /callback child.
 */
export default function SalesforcePage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission('integration', 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: SALESFORCE_STATUS_KEY, queryFn: salesforceService.getStatus });

  const connect = useMutation({
    mutationFn: salesforceService.connect,
    // Hand the browser to Salesforce; it comes back to /config/integrations/salesforce/callback.
    onSuccess: (authUrl) => window.location.assign(authUrl),
  });

  const disconnect = useMutation({
    mutationFn: salesforceService.disconnect,
    onSuccess: (revoked) => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: SALESFORCE_STATUS_KEY });
      void qc.invalidateQueries({ queryKey: SALESFORCE_RECORD_STATUS_KEY });
      toast.success(
        revoked
          ? 'Salesforce disconnected.'
          : 'Salesforce disconnected here. Access could not be revoked at Salesforce — remove StoneSuite from your connected apps.',
      );
    },
  });

  const check = useMutation({
    mutationFn: salesforceService.check,
    onSuccess: () => toast.success('Salesforce answered: the connection is working.'),
    // A refused check marks the connection lost; a working one clears the mark.
    onSettled: () => void qc.invalidateQueries({ queryKey: SALESFORCE_STATUS_KEY }),
  });

  const status = statusQ.data;
  const actionError = [connect.error, disconnect.error, check.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={SALESFORCE_LOGO} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Salesforce"
            subtitle="Connect your Salesforce org to keep leads, prospects and customers in step with StoneSuite."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading Salesforce connection…" />
      ) : statusQ.error ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the Salesforce connection.')}</ErrorNote>
      ) : status && !status.configured ? (
        <ErrorNote role="status">
          Salesforce is not set up on this server yet. Ask your StoneSuite administrator to add the Salesforce app
          credentials.
        </ErrorNote>
      ) : status?.connected ? (
        <div className="grid max-w-5xl gap-6">
          {status.appRefusedAt && <ProviderUnavailableNotice appName="Salesforce" since={status.appRefusedAt} />}
          {!status.appRefusedAt && status.lostAt && (
            <ConnectionLostNotice
              appName="Salesforce"
              lostAt={status.lostAt}
              canConfigure={canConfigure}
              reconnecting={connect.isPending}
              onReconnect={() => connect.mutate()}
            />
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <SalesforceConnectionCard
              status={status}
              canConfigure={canConfigure}
              checking={check.isPending}
              onCheck={() => check.mutate()}
              onDisconnect={() => setConfirming(true)}
            />
            <SalesforceSyncPanel status={status} canConfigure={canConfigure} />
          </div>
          <SalesforceActivityList instanceUrl={status.instanceUrl} />
        </div>
      ) : (
        <section aria-label="Connect Salesforce" className={`${CARD} max-w-3xl`}>
          <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Not connected</h2>
          <p className="mt-1 text-xs text-stone-500">
            Connecting authorizes StoneSuite to read and write Leads, Accounts and Contacts in one Salesforce org. You
            will be sent to Salesforce to sign in and approve access, then brought back here.
          </p>
          {canConfigure ? (
            <button
              type="button"
              onClick={() => connect.mutate()}
              disabled={connect.isPending}
              aria-label="Connect to Salesforce"
              className="mt-4 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {connect.isPending ? 'Redirecting…' : 'Connect to Salesforce'}
            </button>
          ) : (
            <div className="mt-3">
              <ErrorNote role="status">
                You don&apos;t have permission to connect Salesforce — it requires Integration Configure access.
              </ErrorNote>
            </div>
          )}
        </section>
      )}

      {Boolean(actionError) && (
        <div className="mt-4">
          <ErrorNote>{apiErrorMessage(actionError, 'The Salesforce request failed.')}</ErrorNote>
        </div>
      )}

      {confirming && (
        <DisconnectSalesforceDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
