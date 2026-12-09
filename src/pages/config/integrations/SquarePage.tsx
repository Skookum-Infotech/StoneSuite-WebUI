import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { SQUARE_STATUS_KEY } from '@/lib/squareQuery';
import { squareService } from '@/services/squareService';
import type { SquareConnectInput, SquareStatus } from '@/types/square';
import { DisconnectSquareDialog } from './DisconnectSquareDialog';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from './integrationsCatalog';
import { SquareConnectionCard } from './SquareConnectionCard';
import { SquareKeysForm } from './SquareKeysForm';
import { SquareLocationCard } from './SquareLocationCard';
import { SquareSavedKeys } from './SquareSavedKeys';
import { SquareSetupGuide } from './SquareSetupGuide';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const SQUARE_LOGO = '/integrations/square.svg';

/**
 * Square, opened from the Integrations hub. The tenant enters their own Square access
 * token; customers then pay invoices online and the payment is recorded here. A tenant
 * can have Square and Stripe connected together.
 */
export default function SquarePage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: SQUARE_STATUS_KEY, queryFn: squareService.getStatus });
  const apply = (next: SquareStatus) => qc.setQueryData(SQUARE_STATUS_KEY, next);
  const refresh = () => void qc.invalidateQueries({ queryKey: SQUARE_STATUS_KEY });

  const connect = useMutation({
    mutationFn: (input: SquareConnectInput) => squareService.connect(input),
    onSuccess: (next, input) => {
      const replaced = statusQ.data?.connected;
      apply(next);
      if (!input.accessToken) toast.success('Signature key saved.');
      else toast.success(replaced ? 'Square token replaced.' : 'Square connected.');
    },
  });
  const check = useMutation({
    mutationFn: squareService.check,
    onSuccess: (next) => {
      apply(next);
      toast.success('Square answered: the token is working.');
    },
    // A refused token changes the saved state, so read it again.
    onError: refresh,
  });
  const disconnect = useMutation({
    mutationFn: squareService.disconnect,
    onSuccess: (next) => {
      setConfirming(false);
      apply(next);
      toast.success('Square disconnected.');
    },
  });

  const status = statusQ.data;
  const actionError = [connect.error, check.error, disconnect.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={SQUARE_LOGO} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Square"
            subtitle="Let customers pay invoices online, into your own Square account."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading Square connection…" />
      ) : !status ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the Square connection.')}</ErrorNote>
      ) : (
        <div className="grid max-w-6xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <div className="grid gap-6">
            {status.connected ? (
              <>
                <SquareConnectionCard
                  status={status}
                  canConfigure={canConfigure}
                  checking={check.isPending}
                  onCheck={() => check.mutate()}
                  onDisconnect={() => setConfirming(true)}
                />
                <SquareLocationCard status={status} canConfigure={canConfigure} onChosen={apply} />
                <SquareSavedKeys
                  status={status}
                  canConfigure={canConfigure}
                  pending={connect.isPending}
                  onSave={connect.mutateAsync}
                  onClose={connect.reset}
                />
              </>
            ) : (
              <section aria-label="Square keys" className={CARD}>
                <h2 className="mb-3 text-sm font-semibold text-stone-950 dark:text-white">Connect your Square account</h2>
                {canConfigure ? (
                  <SquareKeysForm variant="connect" pending={connect.isPending} onSave={connect.mutateAsync} />
                ) : (
                  <ErrorNote role="status">
                    You don&apos;t have permission to connect Square — it requires Integration Configure access.
                  </ErrorNote>
                )}
              </section>
            )}
            {Boolean(actionError) && (
              <ErrorNote>{apiErrorMessage(actionError, 'The Square request failed.')}</ErrorNote>
            )}
          </div>
          <SquareSetupGuide status={status} />
        </div>
      )}

      {confirming && (
        <DisconnectSquareDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
