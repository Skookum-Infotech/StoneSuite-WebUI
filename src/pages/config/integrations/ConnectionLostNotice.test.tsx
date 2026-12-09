import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConnectionLostNotice } from './ConnectionLostNotice';

describe('ConnectionLostNotice', () => {
  it('explains the lost connection and reconnects', async () => {
    const onReconnect = vi.fn();
    render(
      <ConnectionLostNotice appName="HubSpot" lostAt="2026-12-09T10:00:00Z" canConfigure reconnecting={false} onReconnect={onReconnect} />,
    );
    expect(screen.getByRole('alert', { name: 'HubSpot connection lost' })).toHaveTextContent(/no longer accepts/);
    await userEvent.click(screen.getByRole('button', { name: 'Reconnect HubSpot' }));
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it('asks someone with access when the viewer cannot reconnect', () => {
    render(
      <ConnectionLostNotice appName="Ramp" lostAt="2026-12-09T10:00:00Z" canConfigure={false} reconnecting={false} onReconnect={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/Integration Configure access/);
  });
});
