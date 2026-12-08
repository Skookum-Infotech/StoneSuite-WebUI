import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

const SERVER_ERROR_STATUS = 500;

/** One application of money: from a payment or credit, to an invoice or bill. */
export interface ApplyRequest {
  sourceId: string;
  targetId: string;
  amount: number;
}

const fingerprint = (r: ApplyRequest) => JSON.stringify([r.sourceId, r.targetId, r.amount]);

// No reply, or a server/gateway failure: the money may or may not have moved.
const outcomeUnknown = (error: unknown) =>
  isAxiosError(error) && (!error.response || error.response.status >= SERVER_ERROR_STATUS);

/**
 * Apply mutation that is safe to retry from the same open dialog. An unchanged
 * request goes out with the Idempotency-Key of the attempt before it, so the
 * server applies the money once.
 */
export function useApplyMutation<T>({ send, onSuccess, refresh, markStale = [] }: {
  send: (request: ApplyRequest, idempotencyKey: string) => Promise<T>;
  onSuccess: (result: T) => void;
  /** Refetched after a failure, so balances show what the server now holds. */
  refresh: QueryKey[];
  /** Marked stale after a failure but left alone while still on screen. */
  markStale?: QueryKey[];
}) {
  const queryClient = useQueryClient();
  const { keyFor } = useIdempotencyKey();

  const mutation = useMutation({
    mutationFn: (request: ApplyRequest) => send(request, keyFor(fingerprint(request))),
    onSuccess,
    onError: () => {
      refresh.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
      markStale.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey, refetchType: 'none' }));
    },
  });

  /**
   * True when `request` is the one whose outcome we never learned. The refreshed
   * balances may already include it, so they must not block sending it again.
   */
  const isRetry = (request: ApplyRequest) =>
    mutation.isError &&
    outcomeUnknown(mutation.error) &&
    fingerprint(mutation.variables) === fingerprint(request);

  return { ...mutation, isRetry };
}
