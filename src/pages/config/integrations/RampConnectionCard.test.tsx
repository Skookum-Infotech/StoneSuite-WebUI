import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RampStatus } from '@/types/ramp';
import { RampConnectionCard } from './RampConnectionCard';

const STATUS: RampStatus = {
  configured: true,
  connected: true,
  environment: 'sandbox',
  autoSync: true,
  businessName: 'Stone Co',
  connectedBy: 'Ann Lee',
  scopes: ['bills:read', 'bills:write'],
};

function renderCard(canConfigure = true) {
  const onCheck = vi.fn();
  const onDisconnect = vi.fn();
  render(
    <RampConnectionCard
      status={STATUS}
      canConfigure={canConfigure}
      checking={false}
      onCheck={onCheck}
      onDisconnect={onDisconnect}
    />,
  );
  return { onCheck, onDisconnect };
}

describe('RampConnectionCard', () => {
  it('shows the connection details', () => {
    renderCard();
    expect(screen.getByText('Stone Co')).toBeInTheDocument();
    expect(screen.getByText('Sandbox')).toBeInTheDocument();
    expect(screen.getByText(/by Ann Lee/)).toBeInTheDocument();
    expect(screen.getByText('2 granted')).toBeInTheDocument();
  });

  it('checks and disconnects from its buttons', async () => {
    const { onCheck, onDisconnect } = renderCard();
    await userEvent.click(screen.getByRole('button', { name: 'Check Ramp connection' }));
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect Ramp' }));
    expect(onCheck).toHaveBeenCalledOnce();
    expect(onDisconnect).toHaveBeenCalledOnce();
  });

  it('offers no actions to someone who cannot configure', () => {
    renderCard(false);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
