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
}

const ROW =
  'flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left disabled:opacity-60';

/**
 * Online payment for an unpaid invoice, through the tenant's own Stripe account: a
 * Pay Online button for the customer; open, copy or create the link for staff. Renders
 * nothing when there is nothing to pay or the tenant takes no online payments.
 */
export function InvoicePayOnlineCard({ invoiceId, statusCode, canCreate }: InvoicePayOnlineCardProps) {
  const qc = useQueryClient();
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

  return (
    <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
      <p className="text-xs font-semibold text-stone-500">Online Payment</p>
      {url && isPortal && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Pay this invoice online"
          className="flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800"
        >
          <CreditCard className="size-4" aria-hidden="true" />
          Pay Online
        </a>
      )}
      {url && !isPortal && (
        <div className="space-y-0.5">
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the payment page" className={ROW}>
            <ExternalLink className="size-4 text-stone-400 shrink-0" aria-hidden="true" />
            Open payment page
          </a>
          <button type="button" onClick={copy} aria-label="Copy payment link" className={ROW}>
            <Copy className="size-4 text-stone-400 shrink-0" aria-hidden="true" />
            Copy payment link
          </button>
        </div>
      )}
      {!url && (
        <button type="button" onClick={() => create.mutate()} disabled={create.isPending} aria-label="Create payment link" className={ROW}>
          {create.isPending
            ? <Loader2 className="size-4 text-stone-400 shrink-0 animate-spin" aria-hidden="true" />
            : <CreditCard className="size-4 text-stone-400 shrink-0" aria-hidden="true" />}
          {create.isPending ? 'Creating…' : 'Create payment link'}
        </button>
      )}
    </div>
  );
}
