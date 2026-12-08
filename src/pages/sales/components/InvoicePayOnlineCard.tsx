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
  'flex w-full items-center justify-center gap-2 rounded-full bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-700 disabled:opacity-60';
const SECONDARY =
  'flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-stone-600 transition-colors hover:bg-stone-100';
// The half circles bitten out of the slip's sides, in the page's own background.
const NOTCH = 'absolute top-1/2 size-4 -translate-y-1/2 rounded-full border border-brand bg-stone-50';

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
    <section aria-labelledby={headingId} className="mb-4 overflow-hidden rounded-2xl border border-brand bg-white shadow-md">
      <div className="bg-brand/15 px-5 pt-4 pb-3 text-center">
        <h2 id={headingId} className="text-xs font-semibold text-stone-600">Online Payment</h2>
        <p className="mt-2 text-3xl font-bold tabular-nums break-words text-stone-900">{amountDue}</p>
        <p className="mt-0.5 text-xs text-stone-500">Balance due</p>
      </div>

      {/* Tear line, as on a payment slip. */}
      <div aria-hidden="true" className="relative h-4">
        <span className={`${NOTCH} -left-2`} />
        <span className="absolute inset-x-4 top-1/2 border-t-2 border-dashed border-stone-200" />
        <span className={`${NOTCH} -right-2`} />
      </div>

      <div className="space-y-1 px-4 pt-2">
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

      <p className="flex items-center justify-center gap-1.5 pt-2 pb-3 text-2xs text-stone-500">
        <Lock className="size-3" aria-hidden="true" />
        Secured by Stripe
      </p>
    </section>
  );
}
