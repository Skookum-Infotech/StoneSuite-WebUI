import { Loader2, ShieldCheck } from 'lucide-react';

/** The checkpoint status a document passes through on its way out of Draft:
 *  Pending Approval almost everywhere, Submitted on an expense claim. No module
 *  has both. */
const SUBMIT_FOR_APPROVAL_CODES: readonly string[] = ['PAPV', 'SUBM'];
const LABEL = 'Submit for Approval';
const BLOCKED_REASON = 'Awaiting approval sign-off';

const PRIMARY_BTN =
  'inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-900 shadow-sm transition-all hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed';

// The forward status button a Draft document owes before it may go anywhere
// else: "Submit for Approval" (DRFT->PAPV, or DRFT->SUBM). It belongs in the page header,
// beside the action it unlocks — on Invoice, Quote, Estimate and Sales Order it
// used to exist only as an option inside the sidebar's status pill, below the
// fold, while the header offered "Send to Customer" regardless of status. The
// next step was hidden and the step after it was the loud one, so sending a
// Draft emailed the document from behind the approval gate and then left the
// record where it was, the move to Sent being illegal.
//
// Renders nothing unless the record's own `nextStatusCodes` still offers the
// checkpoint: with nobody configured to approve, the backend collapses it out
// and the document goes straight on. Rendered as a fragment so the button is a
// direct child of CrmPageHeader's actions wrapper (its mobile sizing targets
// them). Purchase Order and Vendor Payment keep their own header-action
// components — they render a whole row of per-status moves, not just this one.
export function SubmitForApprovalButton({ nextCodes, gated, canTransition, onTransition, transitioning }: {
  /** The record's legal next-moves, from the module's own `*NextCodes` helper. */
  nextCodes: string[];
  /** Whether the record is blocked on approval sign-off right now. */
  gated?: boolean;
  canTransition: boolean;
  onTransition: (code: string) => void;
  transitioning?: boolean;
}) {
  const submitCode = nextCodes.find((code) => SUBMIT_FOR_APPROVAL_CODES.includes(code));
  if (!canTransition || !submitCode) return null;

  return (
    <button
      type="button"
      onClick={() => onTransition(submitCode)}
      disabled={gated || transitioning}
      title={gated ? BLOCKED_REASON : undefined}
      aria-label={LABEL}
      className={PRIMARY_BTN}
    >
      {transitioning
        ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        : <ShieldCheck className="size-3.5" aria-hidden="true" />}
      {LABEL}
    </button>
  );
}
