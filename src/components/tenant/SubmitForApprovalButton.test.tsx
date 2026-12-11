import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SubmitForApprovalButton } from './SubmitForApprovalButton';

function renderButton(props: Partial<Parameters<typeof SubmitForApprovalButton>[0]> = {}) {
  const onTransition = vi.fn();
  render(
    <SubmitForApprovalButton
      nextCodes={['PAPV', 'CANC']}
      canTransition
      onTransition={onTransition}
      {...props}
    />,
  );
  return { onTransition };
}

const button = () => screen.queryByRole('button', { name: 'Submit for Approval' });

describe('SubmitForApprovalButton', () => {
  it('submits the record to the approval checkpoint', async () => {
    const { onTransition } = renderButton();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Submit for Approval' }));

    expect(onTransition).toHaveBeenCalledOnce();
    expect(onTransition).toHaveBeenCalledWith('PAPV');
  });

  it('submits an expense claim to its own Submitted status', async () => {
    const { onTransition } = renderButton({ nextCodes: ['SUBM'] });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Submit for Approval' }));

    expect(onTransition).toHaveBeenCalledWith('SUBM');
  });

  it('renders nothing when the checkpoint is collapsed away (nobody approves)', () => {
    renderButton({ nextCodes: ['SENT', 'CANC'] });

    expect(button()).toBeNull();
  });

  it('renders nothing once the record is past Draft', () => {
    renderButton({ nextCodes: [] });

    expect(button()).toBeNull();
  });

  it('renders nothing without the transition permission', () => {
    renderButton({ canTransition: false });

    expect(button()).toBeNull();
  });

  it('explains itself instead of firing while the record waits on sign-off', () => {
    renderButton({ gated: true });

    expect(button()).toBeDisabled();
    expect(button()).toHaveAttribute('title', 'Awaiting approval sign-off');
  });

  it('disables while a move is in flight', () => {
    renderButton({ transitioning: true });

    expect(button()).toBeDisabled();
  });
});
