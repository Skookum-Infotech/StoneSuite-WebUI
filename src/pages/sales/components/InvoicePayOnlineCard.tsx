import { useId, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, CreditCard, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { INVOICE_PAYABLE_STATUSES } from '@/lib/invoiceForm';
import { payLinkKey } from '@/lib/stripeQuery';
import { stripeService } from '@/services/stripeService';
import { isPortalSession } from '@/store/useAuthStore';

interface InvoicePayOnlineCardProps {
  invoiceId: string;
  statusCode: string;
  /** The user may create a missing link. */
  canCreate: boolean;
  /** The balance still owed, already formatted in the invoice's currency. */
  amountDue: string;
  /** What holds this spot when there is nothing to pay online. */
  children?: ReactNode;
}

const PRIMARY =
  'flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-stone-950 transition-opacity hover:opacity-90 disabled:opacity-60';
const SECONDARY =
  'flex w-full items-center justify-center gap-2 rounded-lg border border-stone-600 px-4 py-2 text-xs font-semibold text-stone-200 transition-colors hover:bg-stone-800';

/**
 * Online payment for an unpaid invoice, through the tenant's own Stripe account: the
 * balance with a Pay Online button for the customer; open, copy or create the link for
 * staff. Renders its children when there is nothing to pay or the tenant takes no
 * online payments. The links stay in this tab so Stripe can bring the payer back.
 */
export function InvoicePayOnlineCard({ invoiceId, statusCode, canCreate, amountDue, children }: InvoicePayOnlineCardProps) {
  const qc = useQueryClient();
  const headingId = useId();
  const payable = INVOICE_PAYABLE_STATUSES.has(statusCode);
  const linkQ = useQuery({
    queryKey: payLinkKey(invoiceId),
    queryFn: () => stripeService.getPayLink(invoiceId),
    enabled: payable,
  });
  const create = useMutation({
    mutationFn: () => stripeService.createPayLink(invoiceId),
    onSuccess: (next) => {
      qc.setQueryData(payLinkKey(invoiceId), next);
      if (next.url) toast.success('Payment link created.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not create the payment link.')),
  });

  const url = linkQ.data?.url;
  const isPortal = isPortalSession();
  if (!payable || !linkQ.data?.enabled || (!url && (isPortal || !canCreate))) return <>{children}</>;

  const copy = () =>
    navigator.clipboard.writeText(url ?? '').then(
      () => toast.success('Payment link copied.'),
      () => toast.error('Could not copy the link.'),
    );

  return (
    <section aria-labelledby={headingId} className="mb-4 rounded-2xl bg-stone-900 p-5 text-white shadow-lg ring-2 ring-brand">
      <h2 id={headingId} className="text-xs font-semibold text-stone-300">Online Payment</h2>
      <p className="mt-3 text-3xl font-bold tabular-nums break-words">{amountDue}</p>
      <p className="text-xs text-stone-400">Balance due</p>

      <div className="mt-4 space-y-2">
        {url && isPortal && (
          <a href={url} aria-label="Pay this invoice online" className={PRIMARY}>
            <CreditCard className="size-4" aria-hidden="true" />
            Pay Online
          </a>
        )}
        {url && !isPortal && (
          <>
            <a href={url} aria-label="Open the payment page" className={PRIMARY}>
              <CreditCard className="size-4" aria-hidden="true" />
              Open payment page
            </a>
            <button type="button" onClick={copy} aria-label="Copy payment link" className={SECONDARY}>
              <Copy className="size-3.5" aria-hidden="true" />
              Copy payment link
            </button>
          </>
        )}
        {!url && (
          <button type="button" onClick={() => create.mutate()} disabled={create.isPending} aria-label="Create payment link" className={PRIMARY}>
            {create.isPending
              ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              : <CreditCard className="size-4" aria-hidden="true" />}
            {create.isPending ? 'Creating…' : 'Create payment link'}
          </button>
        )}
      </div>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-2xs text-stone-400">
        <Lock className="size-3" aria-hidden="true" />
        Secured by Stripe
      </p>
    </section>
  );
}
