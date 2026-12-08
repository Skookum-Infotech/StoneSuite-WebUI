import { CheckCircle2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';

// The invoice id arrives in the address, so only a record id is ever put in a link.
const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where Stripe sends a customer after they pay an invoice online. Public: most payers
 * have no account, so it shows nothing about the invoice and reads nothing.
 */
export default function PaymentCompletePage() {
  const [params] = useSearchParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const invoiceId = params.get('invoice') ?? '';

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto mb-3 size-10 text-green-500" aria-hidden="true" />
        <h1 className="text-lg font-bold text-stone-900">Thank you for your payment</h1>
        <p className="mt-2 text-sm text-stone-500">
          Stripe has your payment. The invoice updates as soon as it is confirmed. You can close this page.
        </p>
        {isAuthenticated && RECORD_ID.test(invoiceId) && (
          <Link
            to={`/sales/invoice/${invoiceId}`}
            aria-label="View invoice"
            className="mt-5 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-stone-950"
          >
            View invoice
          </Link>
        )}
      </div>
    </main>
  );
}
