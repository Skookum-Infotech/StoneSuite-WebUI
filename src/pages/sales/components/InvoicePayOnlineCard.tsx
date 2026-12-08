import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, CreditCard, ExternalLink, Loader2 } from 'lucide-react';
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
}

const PRIMARY =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-stone-950 shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60';
const SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 shadow-sm transition-colors hover:bg-stone-50';

/**
 * Online payment for an unpaid invoice, through the tenant's own Stripe account: a
 * banner with a Pay Online button for the customer; open, copy or create the link for
 * staff. Renders nothing when there is nothing to pay or the tenant takes no online
 * payments.
 */
export function InvoicePayOnlineCard({ invoiceId, statusCode, canCreate, amountDue }: InvoicePayOnlineCardProps) {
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
  if (!payable || !linkQ.data?.enabled || (!url && (isPortal || !canCreate))) return null;

  const copy = () =>
    navigator.clipboard.writeText(url ?? '').then(
      () => toast.success('Payment link copied.'),
      () => toast.error('Could not copy the link.'),
    );

  const hint = !url ? 'no payment link yet' : isPortal ? 'pay securely through Stripe' : 'your customer can pay through Stripe';

  return (
    <section
      aria-labelledby={headingId}
      className="flex shrink-0 flex-col gap-3 border-b border-l-4 border-stone-200 border-l-brand bg-brand/10 px-5 py-3 sm:flex-row sm:items-center sm:justify-between 3xl:px-12 4xl:px-16"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-stone-950">
          <CreditCard className="size-4" aria-hidden="true" />
        </span>
        <div>
          <h2 id={headingId} className="text-sm font-semibold text-stone-900">Online Payment</h2>
          <p className="text-xs text-stone-600">{amountDue} due · {hint}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {url && isPortal && (
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Pay this invoice online" className={PRIMARY}>
            <CreditCard className="size-4" aria-hidden="true" />
            Pay Online
          </a>
        )}
        {url && !isPortal && (
          <>
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the payment page" className={PRIMARY}>
              <ExternalLink className="size-4" aria-hidden="true" />
              Open payment page
            </a>
            <button type="button" onClick={copy} aria-label="Copy payment link" className={SECONDARY}>
              <Copy className="size-4" aria-hidden="true" />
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
    </section>
  );
}
