import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RAMP_LOG_KEY, RAMP_PULL_KEY, RAMP_RECORD_KEYS, RAMP_RECORD_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';

/** How long before opening vendor bills asks again; the server keeps the same limit for everyone. */
const ASK_AGAIN_MS = 2 * 60_000;

/**
 * Brings in what changed in Ramp when a vendor bill or vendor payment page opens. The
 * page shows what it has straight away, and its records are loaded again only if
 * something came in. It is a background extra: a tenant without Ramp gets a quick
 * "nothing changed", and a failure is left to the Ramp page's activity list.
 */
export function useRampOpenSync(): void {
  const qc = useQueryClient();
  useQuery({
    queryKey: RAMP_PULL_KEY,
    queryFn: async () => {
      const changed = await rampService.pull();
      if (changed) {
        // A first load still under way may have read the records before the change, and
        // invalidating would settle for its answer: stop it so they are read again.
        await Promise.all(RAMP_RECORD_KEYS.map((queryKey) => qc.cancelQueries({ queryKey })));
        [...RAMP_RECORD_KEYS, RAMP_LOG_KEY, RAMP_RECORD_STATUS_KEY].forEach(
          (queryKey) => void qc.invalidateQueries({ queryKey }),
        );
      }
      return changed;
    },
    staleTime: ASK_AGAIN_MS,
    retry: false,
    refetchOnReconnect: false,
  });
}
