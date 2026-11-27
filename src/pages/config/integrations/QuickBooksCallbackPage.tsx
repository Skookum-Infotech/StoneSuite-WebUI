import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { parseQuickBooksCallback, QUICKBOOKS_STATUS_KEY } from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';

const QUICKBOOKS_PATH = '/config/integrations/quickbooks';

/** Landing page for Intuit's redirect: posts the code to the backend, then returns to the QuickBooks page. */
export default function QuickBooksCallbackPage() {
  const qc = useQueryClient();
  const { search } = useLocation();
  const parsed = useMemo(() => parseQuickBooksCallback(search), [search]);
  // The state is single-use, so a StrictMode double-run must not post it twice.
  const started = useRef(false);

  const navigate = useNavigate();
  const [requestError, setRequestError] = useState<string | null>(null);

  // Outcome handling lives in the mutation's own callbacks, not in the hook's
  // returned state: under StrictMode the component remounts while the request
  // is in flight, and the returned result can stay stuck on "pending".
  const complete = useMutation({
    mutationFn: quickbooksService.completeCallback,
    onSuccess: (status) => {
      qc.setQueryData(QUICKBOOKS_STATUS_KEY, status);
      toast.success(`QuickBooks connected${status.companyName ? ` to ${status.companyName}` : ''}.`);
      navigate(QUICKBOOKS_PATH, { replace: true });
    },
    onError: (err) => setRequestError(apiErrorMessage(err, 'Failed to complete the QuickBooks connection.')),
  });
  const { mutate: completeConnection } = complete;

  useEffect(() => {
    if (started.current || !parsed.ok) return;
    started.current = true;
    completeConnection(parsed.params);
  }, [parsed, completeConnection]);

  const errorMessage = !parsed.ok ? parsed.message : requestError;

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader title="QuickBooks" subtitle="Finishing your connection…" />
      {errorMessage ? (
        <div className="max-w-2xl space-y-3">
          <ErrorNote>{errorMessage}</ErrorNote>
          <Link
            to={QUICKBOOKS_PATH}
            aria-label="Back to QuickBooks settings"
            className="text-xs font-semibold text-brand-dark underline-offset-2 hover:underline"
          >
            Back to QuickBooks settings
          </Link>
        </div>
      ) : (
        <Spinner label="Connecting to QuickBooks…" />
      )}
    </div>
  );
}
