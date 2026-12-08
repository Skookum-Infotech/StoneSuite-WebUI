import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RampStatus } from '@/types/ramp';
import { RampWebhookRow } from './RampWebhookRow';

const { setUpWebhook, toastSuccess, toastError } = vi.hoisted(() => ({
  setUpWebhook: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/rampService', () => ({ rampService: { setUpWebhook } }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

const STATUS: RampStatus = { configured: true, connected: true, environment: 'sandbox', autoSync: true };

function renderRow(status: RampStatus = STATUS, canConfigure = true) {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <RampWebhookRow status={status} canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

describe('RampWebhookRow', () => {
  beforeEach(() => {
    [setUpWebhook, toastSuccess, toastError].forEach((m) => m.mockReset());
  });

  it('reads as off for a connection made before webhooks existed', () => {
    renderRow();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set up the Ramp webhook' })).toHaveTextContent('Set up webhook');
  });

  it('sets the webhook up', async () => {
    setUpWebhook.mockResolvedValue({ ...STATUS, webhook: { state: 'active' } });
    renderRow();
    await userEvent.click(screen.getByRole('button', { name: 'Set up the Ramp webhook' }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Ramp webhook set up.'));
    expect(setUpWebhook).toHaveBeenCalledTimes(1);
  });

  it('says why when the server cannot take events', async () => {
    setUpWebhook.mockResolvedValue({ ...STATUS, webhook: { state: 'unavailable' } });
    renderRow();
    await userEvent.click(screen.getByRole('button', { name: 'Set up the Ramp webhook' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('public HTTPS address')));
  });

  it('shows the last event and offers no button where the server is not public', () => {
    renderRow({ ...STATUS, webhook: { state: 'unavailable', lastEventAt: '2026-12-08T10:00:00Z' } });
    expect(screen.getByText('Not available here')).toBeInTheDocument();
    expect(screen.getByText(/Last event:/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('hides the button from people who cannot configure integrations', () => {
    renderRow({ ...STATUS, webhook: { state: 'active' } }, false);
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
