import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useQuickBooksSync } from '@/hooks/useQuickBooksSync';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { quickbooksService } from '@/services/quickbooksService';
import { QUICKBOOKS_LOG_KEY, QUICKBOOKS_STATUS_KEY } from '@/lib/quickbooksQuery';
import { DisconnectQuickBooksDialog } from './DisconnectQuickBooksDialog';
import { ConnectionLostNotice } from './ConnectionLostNotice';
import { ProviderUnavailableNotice } from './ProviderUnavailableNotice';
import { INTEGRATIONS, INTEGRATIONS_PATH } from './integrationsCatalog';
import { QuickBooksActivityList } from './QuickBooksActivityList';
import { QuickBooksConnectionCard } from './QuickBooksConnectionCard';
import { QuickBooksSyncPanel } from './QuickBooksSyncPanel';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

/**
 * QuickBooks Online, opened from the Integrations hub. Connected: the connection and
 * the per-entity syncs side by side, with activity underneath; otherwise one card to
 * connect. The route stays /config/integrations/quickbooks — Intuit's registered
 * redirect URL points at its /callback child.
 */
export default function QuickBooksPage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission('integration', 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: QUICKBOOKS_STATUS_KEY, queryFn: quickbooksService.getStatus });
  const sync = useQuickBooksSync();

  const connect = useMutation({
    mutationFn: quickbooksService.connect,
    // Hand the browser to Intuit; it comes back to /config/integrations/quickbooks/callback.
    onSuccess: (authUrl) => window.location.assign(authUrl),
  });

  const disconnect = useMutation({
    mutationFn: quickbooksService.disconnect,
    onSuccess: (revoked) => {
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
      toast.success(
        revoked
          ? 'QuickBooks disconnected.'
          : 'QuickBooks disconnected here. Access could not be revoked at Intuit — remove StoneSuite from your QuickBooks connected apps.',
      );
    },
  });

  const check = useMutation({
    mutationFn: quickbooksService.check,
    onSuccess: (r) => toast.success(`QuickBooks answered: ${r.companyName || 'connection is working'}.`),
    // Success or failure, the backend logged the attempt.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });
      // A refused check marks the connection lost; a working one clears the mark.
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_STATUS_KEY });
    },
  });

  const status = statusQ.data;
  const actionError = [connect.error, disconnect.error, check.error, sync.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={INTEGRATIONS[0].logo} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="QuickBooks Online"
            subtitle="Connect your QuickBooks Online company and keep it in step with StoneSuite."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading QuickBooks connection…" />
      ) : statusQ.error ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the QuickBooks connection.')}</ErrorNote>
      ) : status && !status.configured ? (
        <ErrorNote role="status">
          QuickBooks is not set up on this server yet. Ask your StoneSuite administrator to add the Intuit app
          credentials.
        </ErrorNote>
      ) : status?.connected ? (
        <div className="space-y-6">
          {status.appRefusedAt && <ProviderUnavailableNotice appName="QuickBooks" since={status.appRefusedAt} />}
          {!status.appRefusedAt && status.lostAt && (
            <ConnectionLostNotice
              appName="QuickBooks"
              lostAt={status.lostAt}
              canConfigure={canConfigure}
              reconnecting={connect.isPending}
              onReconnect={() => connect.mutate()}
            />
          )}
          <div className="grid items-stretch gap-6 xl:grid-cols-2">
            <QuickBooksConnectionCard
              status={status}
              canConfigure={canConfigure}
              checking={check.isPending}
              onCheck={() => check.mutate()}
              onDisconnect={() => setConfirming(true)}
            />
            <QuickBooksSyncPanel status={status} canConfigure={canConfigure} action={sync} />
          </div>
          <QuickBooksActivityList />
        </div>
      ) : (
        <section aria-label="Connect QuickBooks" className={`${CARD} max-w-3xl`}>
          <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Not connected</h2>
          <p className="mt-1 text-xs text-stone-500">
            Connecting authorizes StoneSuite to read and write accounting data in one QuickBooks company. You will be
            sent to Intuit to sign in and choose the company, then brought back here. Environment:{' '}
            <span className="capitalize">{status?.environment}</span>.
          </p>
          {canConfigure ? (
            <button
              type="button"
              onClick={() => connect.mutate()}
              disabled={connect.isPending}
              aria-label="Connect to QuickBooks"
              className="mt-4 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {connect.isPending ? 'Redirecting…' : 'Connect to QuickBooks'}
            </button>
          ) : (
            <div className="mt-3">
              <ErrorNote role="status">
                You don&apos;t have permission to connect QuickBooks — it requires Integration Configure access.
              </ErrorNote>
            </div>
          )}
        </section>
      )}

      {Boolean(actionError) && (
        <div className="mt-4">
          <ErrorNote>{apiErrorMessage(actionError, 'The QuickBooks request failed.')}</ErrorNote>
        </div>
      )}

      {confirming && (
        <DisconnectQuickBooksDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
