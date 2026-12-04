import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { EmailNotificationsCard } from './EmailNotificationsCard';
import { notifyClient } from '@/api/notifyClient';

// Mocked at the HTTP client, so the service's request and response shapes are covered too.
vi.mock('@/api/notifyClient', () => ({ notifyClient: { get: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const getMock = vi.mocked(notifyClient.get);
const putMock = vi.mocked(notifyClient.put);

let stored: boolean;

function renderCard() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EmailNotificationsCard />
    </QueryClientProvider>,
  );
}

const findSwitch = () => screen.findByRole('switch', { name: 'Email me my notifications' });

describe('EmailNotificationsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stored = true;
    getMock.mockImplementation(() =>
      Promise.resolve({
        data: {
          success: true,
          data: { effective: { emailEnabled: stored, inAppEnabled: true, pushEnabled: true }, overrides: {} },
        },
      }),
    );
    putMock.mockImplementation((_url, body) => {
      stored = (body as { emailEnabled: boolean }).emailEnabled;
      return Promise.resolve({ data: { success: true } });
    });
  });

  it.each([true, false])('loads the saved preference (%s)', async (enabled) => {
    stored = enabled;
    renderCard();
    expect(await findSwitch()).toHaveAttribute('aria-checked', String(enabled));
    expect(getMock).toHaveBeenCalledWith('/api/preferences');
    expect(screen.getByText(/Password resets, sign-in codes and invitations are always emailed\./)).toBeInTheDocument();
  });

  it('saves as soon as it is toggled and confirms', async () => {
    renderCard();
    await userEvent.click(await findSwitch());

    expect(putMock).toHaveBeenCalledWith('/api/preferences', { emailEnabled: false });
    expect(await findSwitch()).not.toBeChecked();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Email notifications are off.'));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('puts the switch back and shows an error when saving fails', async () => {
    let fail: (reason: Error) => void = () => {};
    putMock.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
    renderCard();
    const control = await findSwitch();
    await userEvent.click(control);

    await waitFor(() => expect(control).not.toBeChecked());
    expect(control).toBeDisabled();
    fail(new Error('boom'));

    await waitFor(() => expect(control).toBeChecked());
    expect(control).toBeEnabled();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('keeps the choice after a reload', async () => {
    const first = renderCard();
    await userEvent.click(await findSwitch());
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    first.unmount();

    // A new QueryClient has no cache, as after a page reload.
    renderCard();
    expect(await findSwitch()).not.toBeChecked();
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('offers a retry when it cannot load', async () => {
    getMock.mockRejectedValueOnce(new Error('boom'));
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await findSwitch()).toBeChecked();
  });
});
