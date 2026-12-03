import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { parseSalesforceCallback, SALESFORCE_STATUS_KEY } from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';

const SALESFORCE_PATH = '/config/integrations/salesforce';

/** Landing page for Salesforce's redirect: posts the code to the backend, then returns to the Salesforce page. */
export default function SalesforceCallbackPage() {
  const qc = useQueryClient();
  const { search } = useLocation();
  const parsed = useMemo(() => parseSalesforceCallback(search), [search]);
  // The state is single-use, so a StrictMode double-run must not post it twice.
  const started = useRef(false);

  const navigate = useNavigate();
  const [requestError, setRequestError] = useState<string | null>(null);

  // Outcome handling lives in the mutation's own callbacks, not in the hook's
  // returned state: under StrictMode the component remounts while the request
  // is in flight, and the returned result can stay stuck on "pending".
  const complete = useMutation({
    mutationFn: salesforceService.completeCallback,
    onSuccess: (status) => {
      qc.setQueryData(SALESFORCE_STATUS_KEY, status);
      toast.success(`Salesforce connected${status.orgId ? ` (org ${status.orgId})` : ''}.`);
      navigate(SALESFORCE_PATH, { replace: true });
    },
    onError: (err) => setRequestError(apiErrorMessage(err, 'Failed to complete the Salesforce connection.')),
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
      <PageHeader title="Salesforce" subtitle="Finishing your connection…" />
      {errorMessage ? (
        <div className="max-w-2xl space-y-3">
          <ErrorNote>{errorMessage}</ErrorNote>
          <Link
            to={SALESFORCE_PATH}
            aria-label="Back to Salesforce settings"
            className="text-xs font-semibold text-brand-dark underline-offset-2 hover:underline"
          >
            Back to Salesforce settings
          </Link>
        </div>
      ) : (
        <Spinner label="Connecting to Salesforce…" />
      )}
    </div>
  );
}
