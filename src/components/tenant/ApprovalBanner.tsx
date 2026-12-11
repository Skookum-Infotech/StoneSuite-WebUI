import type { ReactNode } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';

/** Full-width banner shown between a detail page's record header and its tab
 *  bar whenever the record is awaiting approval — surfaces the assigned
 *  approver(s) and the Approve action without needing to scroll to the
 *  sidebar. Renders nothing once the record is approved or approval isn't
 *  required. Shared across CRM (Lead/Prospect/Customer) and the relational
 *  Sales/Purchases modules, which reach it through {@link RecordApprovalBanner}.
 *  `status`/`rejection` show a rejected record's red banner; the Reject
 *  control itself is a separate dialog ({@link RejectRecordDialog} for CRM,
 *  {@link RejectApprovalDialog} for the relational modules) handed in through
 *  `actions` and rendered alongside Approve inside this bar.
 *
 *  Messaging and the Approve control differ by who's looking and how far
 *  along quorum is (a status can require more than one approver -- e.g. 2 --
 *  and every one of them has to sign off before the gate clears, not just
 *  the first):
 *   - Not an approver (canApprove false): informational only, no button --
 *     a disabled "Approve" a caller can't use just invites a confused click.
 *   - The configured approver who hasn't signed off yet (canApprove true,
 *     callerAlreadyApproved false, isOverride false): a plain "needs your
 *     approval" call to action, naming how many sign-offs are still needed
 *     when more than one is required.
 *   - The configured approver who already signed off this round
 *     (callerAlreadyApproved true): no button (clicking again would be a
 *     no-op) -- confirms their part is done and names who's still pending.
 *   - A super admin who isn't personally configured as an approver
 *     (isOverride true): still gets the button, but labeled as an override
 *     so it's clear this bypasses the normal sign-off (skips quorum
 *     entirely) rather than counting as the assigned approver's decision
 *     (the backend logs it distinctly as "approve_override" for the same
 *     reason).
 *   - Nobody left to ask (`approverNames` empty): either quorum is already met
 *     and the gate just never re-opened -- an approver removed after signing
 *     off -- in which case Approve is offered to anyone who can approve,
 *     already-signed-off callers included, since approving again is what
 *     re-runs the quorum check; or no approver can act at all, which only a
 *     Super Admin override clears.
 *   - CRM only, status 'rejected': a distinct red banner naming who rejected
 *     it and why, with no Approve/Reject controls -- the record must be
 *     edited (which resubmits it) before it can be acted on again. */
export function ApprovalBanner({
  status = 'pending',
  approverNames,
  canApprove,
  isOverride,
  requiredApprovals,
  approvedCount,
  callerAlreadyApproved,
  onApprove,
  approving,
  rejection,
  actions,
  resubmitVia = 'edit',
}: {
  /** 'pending' (default) is Sales' only state. CRM also passes 'rejected'. */
  status?: 'pending' | 'rejected';
  /** Names of approvers still awaiting sign-off this round (for CRM, which
   *  has no per-approver progress tracking, this is simply every configured
   *  approver). */
  approverNames: string[];
  canApprove: boolean;
  isOverride?: boolean;
  /** How many sign-offs the current status's quorum needs, e.g. 2. Omit for
   *  callers (CRM) that don't track quorum progress. */
  requiredApprovals?: number;
  /** How many of them have signed off so far. */
  approvedCount?: number;
  /** True when the caller is a configured approver who already signed off
   *  this round -- their part is done, but quorum may still need others. */
  callerAlreadyApproved?: boolean;
  onApprove: () => void;
  approving?: boolean;
  /** CRM only: who rejected the record and why — set together with
   *  status="rejected". */
  rejection?: { byName?: string; reason?: string };
  /** Extra controls rendered alongside Approve, inside this same full-width
   *  bar — a record's Reject trigger ({@link RejectRecordDialog} for CRM,
   *  {@link RejectApprovalDialog} for Sales/Purchases). */
  actions?: ReactNode;
  /** How a rejected record gets back to its approvers, for the rejected
   *  banner's wording: 'edit' (CRM, and the Sales/Purchases modules whose
   *  approval gate is their first status -- saving an edit resubmits it) or
   *  'submit' (a record sent back to Draft is submitted for approval again). */
  resubmitVia?: 'edit' | 'submit';
}) {
  if (status === 'rejected') {
    const who = rejection?.byName || 'an approver';
    return (
      <div className="flex flex-col gap-2 border-b border-red-200 bg-red-50 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between 3xl:px-12 4xl:px-16">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldX className="size-4 shrink-0 text-red-500" aria-hidden="true" />
          <p className="text-xs font-medium text-red-800 truncate">
            <span className="font-semibold">Rejected</span>
            {' — '}
            {rejection?.reason ? `${who}: "${rejection.reason}"` : `Rejected by ${who}.`}
            {resubmitVia === 'submit'
              ? ' Make your changes, then submit it for approval again.'
              : ' Edit the record to resubmit it for approval.'}
          </p>
        </div>
      </div>
    );
  }

  const names = approverNames.join(', ');
  const showsProgress = typeof requiredApprovals === 'number' && requiredApprovals > 1;
  const progress = showsProgress ? ` (${approvedCount ?? 0} of ${requiredApprovals} approved)` : '';

  // Nobody is left to ask: the record is gated, yet every approver the server
  // still counts has signed off (or none is left to count). Two different
  // causes, two different ways out -- and before they were told apart, both
  // rendered as "Still waiting on no remaining approver", which named no one
  // and offered no action.
  const required = requiredApprovals ?? 0;
  const signedOff = approvedCount ?? 0;
  const nobodyLeft = approverNames.length === 0;
  /** Quorum is already met but the gate never re-opened: an approver was
   *  removed from the status's config after signing off, so the sign-offs the
   *  record already has now satisfy the smaller quorum, and nothing
   *  re-evaluated it (the backend only compares the two when a sign-off is
   *  recorded). Approving again re-runs that comparison and clears it, so the
   *  button is offered even to a caller who has already approved -- the one
   *  case where clicking Approve twice is not a no-op. */
  const staleGate = nobodyLeft && required > 0 && signedOff >= required;
  /** A sign-off is still owed but no approver can give it: every configured
   *  approver has been deactivated, deleted or removed. Only a Super Admin's
   *  override clears this one. */
  const orphanedGate = nobodyLeft && !staleGate;
  const needsAttention = staleGate || orphanedGate;
  const showButton = canApprove && (!callerAlreadyApproved || staleGate);

  let message: string;
  if (staleGate) {
    message = canApprove
      ? `The approver list changed while this waited, and everyone still assigned has signed off${progress}. Approve to clear it.`
      : `The approver list changed while this waited, and everyone still assigned has signed off${progress} — ask a configured approver or a Super Admin to clear it.`;
  } else if (orphanedGate) {
    message = canApprove
      ? `No configured approver is available to sign this off${progress}. As a Super Admin, you can approve it to clear the gate.`
      : `No configured approver is available to sign this off${progress} — ask a Super Admin to clear it.`;
  } else if (callerAlreadyApproved) {
    message = `You've approved${progress}. Still waiting on ${names}.`;
  } else if (!canApprove) {
    message = `Awaiting approval from ${names}${progress} — you're not a configured approver for this status.`;
  } else if (isOverride) {
    message = `Awaiting approval from ${names}${progress}. As a Super Admin, you can approve this on their behalf.`;
  } else {
    message = `This record needs your approval${progress}.`;
  }

  return (
    <div className="flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between 3xl:px-12 4xl:px-16">
      <div className="flex items-center gap-2 min-w-0">
        {callerAlreadyApproved && !needsAttention ? (
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <ShieldAlert className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
        )}
        <p className="text-xs font-medium text-amber-800 truncate">
          <span className="font-semibold">Pending Approval</span>
          {' — '}
          {message}
        </p>
      </div>

      {(showButton || actions) && (
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {showButton && (
            <button
              type="button"
              onClick={onApprove}
              disabled={approving}
              aria-label={isOverride ? 'Approve this record as Super Admin' : 'Approve this record'}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand/90 disabled:opacity-50"
            >
              <ShieldCheck className="size-3.5" />
              {approving ? 'Approving…' : isOverride ? 'Approve as Super Admin' : 'Approve'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
