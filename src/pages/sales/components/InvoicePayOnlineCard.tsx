import { useId, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { INVOICE_PAYABLE_STATUSES } from '@/lib/invoiceForm';
import { payLinkKey } from '@/lib/payLinkQuery';
import { payLinkService } from '@/services/payLinkService';
import { isPortalSession } from '@/store/useAuthStore';
import type { PayProvider } from '@/types/payLink';
import { PayProviderActions } from './PayProviderActions';
import { PayProviderPicker } from './PayProviderPicker';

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

// The half circles bitten out of the slip's sides, in the page's own background.
const NOTCH = 'absolute top-1/2 size-4 -translate-y-1/2 rounded-full border border-brand bg-stone-50';
const PROVIDER_NAME: Record<PayProvider, string> = { stripe: 'Stripe', square: 'Square' };

/**
 * Online payment for an unpaid invoice, through the tenant's own payment accounts (Stripe,
 * Square, or both): the balance with a pay button per provider for the customer, who
 * picks which to use; open, copy or create each link for staff. Renders its children when
 * there is nothing to pay or the tenant takes no online payments.
 */
export function InvoicePayOnlineCard({ invoiceId, statusCode, canCreate, amountDue, children }: InvoicePayOnlineCardProps) {
  const qc = useQueryClient();
  const headingId = useId();
  const [choice, setChoice] = useState<PayProvider | null>(null);
  const payable = INVOICE_PAYABLE_STATUSES.has(statusCode);
  const linksQ = useQuery({
    queryKey: payLinkKey(invoiceId),
    queryFn: () => payLinkService.getPayLinks(invoiceId),
    enabled: payable,
  });
  const create = useMutation({
    mutationFn: (provider: PayProvider) => payLinkService.createPayLink(invoiceId, provider),
    onSuccess: (next, provider) => {
      qc.setQueryData(payLinkKey(invoiceId), next);
      if (next.providers.some((p) => p.provider === provider && p.url)) toast.success('Payment link created.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not create the payment link.')),
  });

  const isPortal = isPortalSession();
  // A customer sees only links that exist; staff also see providers that still need one.
  const offered = (linksQ.data?.providers ?? []).filter((p) => p.url || (!isPortal && canCreate));
  if (!payable || offered.length === 0) return <>{children}</>;
  const many = offered.length > 1;
  // One set of buttons for the chosen provider, instead of a set per provider.
  const active = offered.find((p) => p.provider === choice) ?? offered[0];
  const securedBy = offered.map((p) => PROVIDER_NAME[p.provider]).join(' and ');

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
        {many && (
          <PayProviderPicker providers={offered.map((p) => p.provider)} selected={active.provider} onSelect={setChoice} />
        )}
        <PayProviderActions
          link={active}
          many={many}
          isPortal={isPortal}
          creating={create.isPending && create.variables === active.provider}
          onCreate={create.mutate}
        />
      </div>

      <p className="flex items-center justify-center gap-1.5 pt-2 pb-3 text-2xs text-stone-500">
        <Lock className="size-3" aria-hidden="true" />
        Secured by {securedBy}
      </p>
    </section>
  );
}
