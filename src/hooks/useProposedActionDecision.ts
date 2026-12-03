import { useState } from 'react';
import { AxiosError } from 'axios';
import { apiErrorMessage } from '@/api/tenantClient';
import { PROPOSED_ACTION_STRINGS as S } from '@/components/proposedAction/proposedActionStrings';
import { useCancelProposedAction, useConfirmProposedAction } from '@/hooks/useProposedActions';
import type { ProposedAction, ProposedActionConfirmResult } from '@/types/proposedAction';

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_GONE = 410;

export interface ProposedActionDecisionCallbacks {
  onConfirmed?: (action: ProposedAction) => void;
  /** Called with the full confirm result (action incl. resultRef, and `replayed`). */
  onConfirmResult?: (result: ProposedActionConfirmResult) => void;
  onCancelled?: (action: ProposedAction) => void;
  /** Called with the raw failure of a confirm/cancel call (any status). */
  onError?: (err: unknown) => void;
}

function errorStatus(err: unknown): number | undefined {
  return err instanceof AxiosError ? err.response?.status : undefined;
}

// 422 carries a server message worth showing verbatim; others get fixed copy.
// 404 never reaches here: it is handled as the non-actionable "unavailable" state.
function errorText(err: unknown): string {
  switch (errorStatus(err)) {
    case HTTP_FORBIDDEN:
      return S.noPermission;
    case HTTP_CONFLICT:
      return S.conflict;
    default:
      return apiErrorMessage(err, S.genericError);
  }
}

/** Confirm/cancel state of one proposed action, shared by every view that shows one. */
export function useProposedActionDecision(action: ProposedAction, callbacks: ProposedActionDecisionCallbacks = {}) {
  const confirmM = useConfirmProposedAction();
  const cancelM = useCancelProposedAction();
  // Latest server-returned copy (or locally-detected expiry) wins over the prop
  // until the parent refetches with the same id.
  const [override, setOverride] = useState<ProposedAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Id of an action the server answered 404 for (unknown, someone else's, or the
  // target record is out of the caller's scope: indistinguishable by design).
  const [unavailableId, setUnavailableId] = useState<string | null>(null);
  const [replayed, setReplayed] = useState(false);

  const current = override && override.id === action.id ? override : action;
  const unavailable = unavailableId === current.id;

  const handleError = (err: unknown) => {
    callbacks.onError?.(err);
    if (errorStatus(err) === HTTP_GONE) setOverride({ ...current, status: 'expired' });
    else if (errorStatus(err) === HTTP_NOT_FOUND) setUnavailableId(current.id);
    else setError(errorText(err));
  };

  const confirm = () => {
    setError(null);
    confirmM.mutate(current.id, {
      onSuccess: (res) => {
        setOverride(res.action);
        setReplayed(res.replayed);
        callbacks.onConfirmed?.(res.action);
        callbacks.onConfirmResult?.(res);
      },
      onError: handleError,
    });
  };

  const cancel = () => {
    setError(null);
    cancelM.mutate(current.id, {
      onSuccess: (a) => {
        setOverride(a);
        callbacks.onCancelled?.(a);
      },
      onError: handleError,
    });
  };

  return {
    current,
    confirm,
    cancel,
    confirming: confirmM.isPending,
    cancelling: cancelM.isPending,
    busy: confirmM.isPending || cancelM.isPending,
    pending: current.status === 'pending' && !unavailable,
    unavailable,
    replayed,
    error,
  };
}
