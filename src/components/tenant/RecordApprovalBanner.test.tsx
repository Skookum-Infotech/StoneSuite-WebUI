import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RecordApprovalBanner } from './RecordApprovalBanner';
import type { ApprovalOverlay } from '@/types/tenant';

const pending: ApprovalOverlay = {
  gated: true,
  approvers: [{ id: 'a1', name: 'Alice Approver', approved: false }],
  requiredApprovals: 1,
  approvedCount: 0,
  canApprove: true,
  isOverride: false,
  callerAlreadyApproved: false,
  canReject: true,
};

const rejection = { byName: 'Alice Approver', reason: 'Wrong vendor', at: '2026-09-19T10:00:00Z' };

function renderBanner(record: ApprovalOverlay, props: { withReject?: boolean; resubmitVia?: 'edit' | 'submit' } = {}) {
  const onApprove = vi.fn();
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RecordApprovalBanner
        record={record}
        onApprove={onApprove}
        reject={props.withReject === false ? undefined : {
          noun: 'purchase order', run: vi.fn().mockResolvedValue({}), onRejected: vi.fn(),
        }}
        resubmitVia={props.resubmitVia}
      />
    </QueryClientProvider>,
  );
  return { onApprove };
}

describe('RecordApprovalBanner', () => {
  it('renders nothing for a record that is neither awaiting approval nor rejected', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RecordApprovalBanner record={{ ...pending, gated: false, canReject: false }} onApprove={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('offers a configured approver both Approve and Reject while the record is pending', async () => {
    const { onApprove } = renderBanner(pending);

    expect(screen.getByText(/needs your approval/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject this purchase order' })).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Approve this record' }));
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the server says the caller cannot reject', { ...pending, canReject: false }, true],
    ['the page supplies no reject action', pending, false],
  ])('hides Reject when %s', (_why, record, withReject) => {
    renderBanner(record, { withReject });
    expect(screen.queryByRole('button', { name: /^Reject this/ })).not.toBeInTheDocument();
  });

  it('offers no controls to someone who is not an approver, only who it is waiting on', () => {
    renderBanner({ ...pending, canApprove: false, canReject: false });

    expect(screen.getByText(/Awaiting approval from Alice Approver/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  // The reported bug: two approvers were configured, one signed off, then an
  // admin removed the other. Quorum (now 1) is already met by the sign-off the
  // record has, but nothing re-evaluated the gate, so it stayed pending with
  // nobody listed as outstanding.
  const staleGate: ApprovalOverlay = {
    gated: true,
    approvers: [{ id: 'a1', name: 'Alice Approver', approved: true }],
    requiredApprovals: 1,
    approvedCount: 1,
    canApprove: true,
    isOverride: false,
    callerAlreadyApproved: true,
    canReject: true,
  };

  it('explains a gate left behind by an approver removal, and offers a way to clear it', async () => {
    const { onApprove } = renderBanner(staleGate);

    expect(screen.getByText(/approver list changed while this waited/i)).toBeInTheDocument();
    expect(screen.queryByText(/no remaining approver/i)).toBeNull();

    // Approving again is what re-runs the quorum check server-side, so the
    // button is offered even though this caller has already signed off.
    await userEvent.click(screen.getByRole('button', { name: 'Approve this record' }));
    expect(onApprove).toHaveBeenCalledOnce();
  });

  it('tells a non-approver who can clear a gate left behind by an approver removal', () => {
    renderBanner({ ...staleGate, canApprove: false, callerAlreadyApproved: false, canReject: false });

    expect(screen.getByText(/ask a configured approver or a Super Admin to clear it/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Approve this record/ })).toBeNull();
  });

  it('names the override as the only way out when no approver can act at all', () => {
    renderBanner({
      ...staleGate,
      approvers: [],
      approvedCount: 0,
      callerAlreadyApproved: false,
      isOverride: true,
    });

    expect(screen.getByText(/No configured approver is available to sign this off/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve this record as Super Admin' })).toBeInTheDocument();
  });

  it('asks a non-super-admin to find one when no approver can act at all', () => {
    renderBanner({
      ...staleGate,
      approvers: [],
      approvedCount: 0,
      canApprove: false,
      callerAlreadyApproved: false,
      canReject: false,
    });

    expect(screen.getByText(/ask a Super Admin to clear it/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Approve this record/ })).toBeNull();
  });

  it('still waits on a named co-approver when one is genuinely outstanding', () => {
    renderBanner({
      ...staleGate,
      approvers: [
        { id: 'a1', name: 'Alice Approver', approved: true },
        { id: 'a2', name: 'Bob Approver', approved: false },
      ],
      requiredApprovals: 2,
      approvedCount: 1,
    });

    expect(screen.getByText(/You've approved \(1 of 2 approved\)\. Still waiting on Bob Approver\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Approve this record/ })).toBeNull();
  });

  it('shows who rejected the record and why, with no Approve or Reject, once it was rejected', () => {
    renderBanner({ ...pending, rejection });

    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText(/Alice Approver: "Wrong vendor"/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the rejection on a record that was sent back to Draft and is no longer gated', () => {
    renderBanner({ ...pending, gated: false, canApprove: false, canReject: false, rejection }, { resubmitVia: 'submit' });

    expect(screen.getByText(/"Wrong vendor"/)).toBeInTheDocument();
  });

  it.each([
    ['edit' as const, /Edit the record to resubmit it for approval/],
    ['submit' as const, /submit it for approval again/],
  ])('words the way back for a record resubmitted by %s', (resubmitVia, hint) => {
    renderBanner({ ...pending, rejection }, { resubmitVia });

    expect(screen.getByText(hint)).toBeInTheDocument();
  });

  it('invalidates the inbox and KPI queries once an approve settles', () => {
    const queryClient = new QueryClient();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const ui = (approving: boolean) => (
      <QueryClientProvider client={queryClient}>
        <RecordApprovalBanner record={pending} onApprove={vi.fn()} approving={approving} />
      </QueryClientProvider>
    );
    const { rerender } = render(ui(true));
    expect(spy).not.toHaveBeenCalled();

    rerender(ui(false));

    expect(spy).toHaveBeenCalledWith({ queryKey: ['approvals-inbox'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['dashboard-kpi-strip'] });
  });
});
