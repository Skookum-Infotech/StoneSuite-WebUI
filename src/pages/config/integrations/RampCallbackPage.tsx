import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { parseRampCallback, RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import { INTEGRATIONS_PATH } from './integrationsCatalog';

const RAMP_PATH = `${INTEGRATIONS_PATH}/ramp`;

/** Landing page for Ramp's redirect: posts the code to the backend, then returns to the Ramp page. */
export default function RampCallbackPage() {
  const qc = useQueryClient();
  const { search } = useLocation();
  const parsed = useMemo(() => parseRampCallback(search), [search]);
  // The state is single-use, so a StrictMode double-run must not post it twice.
  const started = useRef(false);

  const navigate = useNavigate();
  const [requestError, setRequestError] = useState<string | null>(null);

  // Outcome handling lives in the mutation's own callbacks, not in the hook's
  // returned state: under StrictMode the component remounts while the request
  // is in flight, and the returned result can stay stuck on "pending".
  const complete = useMutation({
    mutationFn: rampService.completeCallback,
    onSuccess: (status) => {
      qc.setQueryData(RAMP_STATUS_KEY, status);
      toast.success(`Ramp connected${status.businessName ? ` (${status.businessName})` : ''}.`);
      navigate(RAMP_PATH, { replace: true });
    },
    onError: (err) => setRequestError(apiErrorMessage(err, 'Failed to complete the Ramp connection.')),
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
      <PageHeader title="Ramp" subtitle="Finishing your connection…" />
      {errorMessage ? (
        <div className="max-w-2xl space-y-3">
          <ErrorNote>{errorMessage}</ErrorNote>
          <Link
            to={RAMP_PATH}
            aria-label="Back to Ramp settings"
            className="text-xs font-semibold text-brand-dark underline-offset-2 hover:underline"
          >
            Back to Ramp settings
          </Link>
        </div>
      ) : (
        <Spinner label="Connecting to Ramp…" />
      )}
    </div>
  );
}
