import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PaymentSuccessMark } from '@/components/PaymentSuccessMark';
import { invoiceService } from '@/services/invoiceService';
import { useAuthStore } from '@/store/useAuthStore';

// The invoice id arrives in the address, so only a record id is ever followed.
const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The success moment is always seen for this long. */
const MOMENT_MS = 2_500;
/** The provider's notice can lag the redirect; after this, go back regardless. */
const GIVE_UP_MS = 8_000;
const RECHECK_MS = 1_000;
/** Shown when the invoice never read Paid while we waited: nothing here proves a payment. */
const NOT_SEEN_YET = 'We have not seen this payment yet. The invoice updates once the payment provider confirms it.';

/**
 * Where Stripe or Square sends a customer after they pay an invoice online. Anyone can
 * open this address, so it never claims a payment it has not seen: someone signed in
 * sees "Payment successful" only once the invoice reads Paid, then goes back to it.
 * Most payers have no account, so for them it is a plain thank-you page that shows
 * nothing about the invoice.
 */
export default function PaymentCompletePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const invoiceId = params.get('invoice') ?? '';
  const returning = isAuthenticated && RECORD_ID.test(invoiceId);
  const [momentOver, setMomentOver] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);

  const invoiceQ = useQuery({
    // The detail page's own key, so it opens already showing what was read here.
    queryKey: ['invoice', invoiceId],
    queryFn: () => invoiceService.getInvoice(invoiceId),
    enabled: returning,
    retry: false,
    refetchOnMount: 'always',
    refetchInterval: (q) => (q.state.data?.statusCode === 'PAID' ? false : RECHECK_MS),
  });
  const paid = invoiceQ.data?.statusCode === 'PAID';
  const invoiceNumber = invoiceQ.data?.invoiceNumber;

  useEffect(() => {
    if (!returning) return undefined;
    const moment = setTimeout(() => setMomentOver(true), MOMENT_MS);
    const limit = setTimeout(() => setGaveUp(true), GIVE_UP_MS);
    return () => {
      clearTimeout(moment);
      clearTimeout(limit);
    };
  }, [returning]);

  useEffect(() => {
    if (!returning || !momentOver || !(paid || gaveUp)) return;
    if (paid) toast.success(`Invoice ${invoiceNumber} is paid.`, { id: `payment-${invoiceId}` });
    else toast.info(NOT_SEEN_YET, { id: `payment-${invoiceId}` });
    navigate(`/sales/invoice/${invoiceId}`, { replace: true });
  }, [returning, momentOver, paid, gaveUp, invoiceNumber, invoiceId, navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white p-6 text-center">
      {paid && <PaymentSuccessMark />}
      {returning && !paid && <Loader2 className="size-10 animate-spin text-stone-400" aria-hidden="true" />}
      <div role="status" className="motion-safe:animate-success-rise">
        <h1 className="mt-8 text-2xl font-bold text-stone-900">
          {paid ? 'Payment successful' : returning ? 'Checking your payment…' : 'Thank you'}
        </h1>
        <p className="mt-2 text-sm text-stone-500">
          {returning
            ? 'Taking you back to your invoice…'
            : 'If your payment went through, the payment provider emails you a receipt. You can close this page.'}
        </p>
      </div>
      {returning && (
        <div aria-hidden="true" className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full origin-left bg-emerald-500 motion-safe:animate-success-bar" />
        </div>
      )}
    </main>
  );
}
