import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { STRIPE_STATUS_KEY } from '@/lib/stripeQuery';
import { stripeService } from '@/services/stripeService';
import type { StripeKeys, StripeStatus } from '@/types/stripe';
import { DisconnectStripeDialog } from './DisconnectStripeDialog';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from './integrationsCatalog';
import { StripeConnectionCard } from './StripeConnectionCard';
import { StripeKeysForm } from './StripeKeysForm';
import { StripeWebhookCard } from './StripeWebhookCard';

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const STRIPE_LOGO = '/integrations/stripe.svg';

/**
 * Stripe, opened from the Integrations hub. The tenant enters their own Stripe keys;
 * customers then pay invoices online and the payment is recorded here.
 */
export default function StripePage() {
  const qc = useQueryClient();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const [confirming, setConfirming] = useState(false);

  const statusQ = useQuery({ queryKey: STRIPE_STATUS_KEY, queryFn: stripeService.getStatus });
  const apply = (next: StripeStatus) => qc.setQueryData(STRIPE_STATUS_KEY, next);
  const refresh = () => void qc.invalidateQueries({ queryKey: STRIPE_STATUS_KEY });

  const connect = useMutation({
    mutationFn: (keys: StripeKeys) => stripeService.connect(keys),
    onSuccess: (next) => {
      apply(next);
      toast.success('Stripe connected.');
    },
  });
  const check = useMutation({
    mutationFn: stripeService.check,
    onSuccess: (next) => {
      apply(next);
      toast.success('Stripe answered: the key is working.');
    },
    // A refused key changes the saved state, so read it again.
    onError: refresh,
  });
  const disconnect = useMutation({
    mutationFn: stripeService.disconnect,
    onSuccess: (next) => {
      setConfirming(false);
      apply(next);
      toast.success('Stripe disconnected.');
    },
  });

  const status = statusQ.data;
  const actionError = [connect.error, check.error, disconnect.error].find(Boolean);

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <div className="flex items-start gap-3">
        <img src={STRIPE_LOGO} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Stripe"
            subtitle="Let customers pay invoices online, into your own Stripe account."
            action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
          />
        </div>
      </div>

      {statusQ.isLoading ? (
        <Spinner label="Loading Stripe connection…" />
      ) : !status ? (
        <ErrorNote>{apiErrorMessage(statusQ.error, 'Failed to load the Stripe connection.')}</ErrorNote>
      ) : (
        <div className="grid max-w-3xl gap-6">
          {status.connected && (
            <StripeConnectionCard
              status={status}
              canConfigure={canConfigure}
              checking={check.isPending}
              onCheck={() => check.mutate()}
              onDisconnect={() => setConfirming(true)}
            />
          )}
          <section aria-label="Stripe keys" className={CARD}>
            <h2 className="mb-3 text-sm font-semibold text-stone-950 dark:text-white">
              {status.connected ? 'Replace keys' : 'Connect your Stripe account'}
            </h2>
            {canConfigure ? (
              <StripeKeysForm connected={status.connected} pending={connect.isPending} onSave={connect.mutateAsync} />
            ) : (
              <ErrorNote role="status">
                You don&apos;t have permission to connect Stripe — it requires Integration Configure access.
              </ErrorNote>
            )}
          </section>
          <StripeWebhookCard status={status} />
        </div>
      )}

      {Boolean(actionError) && (
        <div className="mt-4 max-w-3xl">
          <ErrorNote>{apiErrorMessage(actionError, 'The Stripe request failed.')}</ErrorNote>
        </div>
      )}

      {confirming && (
        <DisconnectStripeDialog
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
