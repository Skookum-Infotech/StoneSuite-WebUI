import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PROPOSED_ACTION_STRINGS as S } from '@/components/proposedAction/proposedActionStrings';
import { useProposedActionDecision } from '@/hooks/useProposedActionDecision';
import { recordRoute } from '@/lib/recentRecordRoute';
import type { ProposedAction, ProposedActionResultRef } from '@/types/proposedAction';

const STATUS_TEXT = {
  confirmed: 'Created.',
  cancelled: 'Cancelled.',
  expired: 'Expired. Ask again for a new one.',
  failed: S.failedNote,
} as const;

// A logged task has no page of its own, so only a purchase order links out.
function resultRoute(ref: ProposedActionResultRef | undefined): string | null {
  return ref?.resource === 'purchase_order' ? recordRoute('purchases', 'purchase_order', ref.recordId) : null;
}

interface SuggestedActionRowProps {
  action: ProposedAction;
  onResolved: (action: ProposedAction) => void;
  onError: () => void;
}

/** One suggested change in the chat panel: everything it will write, then Confirm or Cancel. */
export function SuggestedActionRow({ action, onResolved, onError }: SuggestedActionRowProps) {
  const { current, confirm, cancel, confirming, cancelling, busy, pending, unavailable, error } =
    useProposedActionDecision(action, { onConfirmed: onResolved, onCancelled: onResolved, onError });
  const { preview, status } = current;
  const route = resultRoute(current.resultRef);

  let statusText = '';
  if (unavailable) statusText = S.unavailable;
  else if (status === 'failed') statusText = current.errorMessage || STATUS_TEXT.failed;
  else if (status !== 'pending') statusText = STATUS_TEXT[status];

  return (
    <div className="space-y-1.5">
      <p className="font-semibold text-stone-700 dark:text-stone-200">{preview.summary}</p>
      <dl aria-label={S.fieldsLabel} className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5">
        {preview.fields.map((f) => (
          <div key={f.label} className="contents">
            <dt className="text-stone-500 dark:text-stone-400">{f.label}</dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-stone-700 dark:text-stone-200">{f.value}</dd>
          </div>
        ))}
      </dl>
      {/* Same height before and after a decision, so the next row's buttons
          don't move under the pointer. */}
      <div className="flex min-h-6 items-center gap-2">
        {pending && (
          <>
            <Button type="button" size="xs" onClick={confirm} disabled={busy} aria-label={`${S.confirm}: ${preview.title}`}>
              {confirming ? S.working : S.confirm}
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={cancel} disabled={busy} aria-label={`${S.cancel}: ${preview.title}`}>
              {cancelling ? S.working : S.cancel}
            </Button>
          </>
        )}
        <p role="status" className={status === 'failed' ? 'text-destructive' : 'text-stone-500 dark:text-stone-400'}>
          {statusText}
        </p>
        {route && <Link to={route} className="font-semibold underline">Open purchase order</Link>}
      </div>
      {pending && error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}
