import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ACTIVITY_PAGE_SIZE } from '@/lib/quickbooksQuery';
import type { QuickBooksLogEntry } from '@/types/quickbooks';
import { QuickBooksActivityList } from './QuickBooksActivityList';

const { syncLog, clearAttention, hasPermission } = vi.hoisted(() => ({
  syncLog: vi.fn(),
  clearAttention: vi.fn(),
  hasPermission: vi.fn(),
}));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { syncLog, clearAttention } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function failure(id: number, entityType: string): QuickBooksLogEntry {
  return {
    id,
    entityType,
    direction: 'pull',
    status: 'error',
    qboId: `q${id}`,
    message: `Skipped ${entityType} ${id}: customer is still a Draft`,
    createdAt: '2026-12-01T08:00:00Z',
  };
}

function success(id: number): QuickBooksLogEntry {
  return {
    id,
    entityType: 'customer',
    direction: 'push',
    status: 'ok',
    message: `Sent customer ${id}`,
    createdAt: '2026-12-01T08:00:00Z',
  };
}

function renderList() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <QuickBooksActivityList />
    </QueryClientProvider>,
  );
}

const attentionPanel = () => screen.findByRole('region', { name: 'QuickBooks items needing attention' });

describe('QuickBooksActivityList', () => {
  // Braces matter: vitest runs a function returned from a hook as cleanup, and mockReset returns the mock.
  beforeEach(() => {
    syncLog.mockReset();
    clearAttention.mockReset();
    hasPermission.mockReset();
    hasPermission.mockReturnValue(true);
  });

  it('shows one page of problems and pages through the rest', async () => {
    const total = ACTIVITY_PAGE_SIZE + 4;
    syncLog.mockResolvedValue(Array.from({ length: total }, (_, i) => failure(total - i, 'invoice')));
    renderList();
    const panel = await attentionPanel();
    expect(within(panel).getAllByRole('listitem')).toHaveLength(ACTIVITY_PAGE_SIZE);
    expect(within(panel).getByText(`1–${ACTIVITY_PAGE_SIZE} of ${total}`)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Previous page of problems' })).toBeDisabled();

    await userEvent.click(within(panel).getByRole('button', { name: 'Next page of problems' }));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(4);
    expect(within(panel).getByText(`${ACTIVITY_PAGE_SIZE + 1}–${total} of ${total}`)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Next page of problems' })).toBeDisabled();
  });

  it('has no pager while everything fits on one page', async () => {
    syncLog.mockResolvedValue([failure(2, 'invoice'), failure(1, 'invoice')]);
    renderList();
    const panel = await attentionPanel();
    expect(within(panel).queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('filters the problems by entity type', async () => {
    syncLog.mockResolvedValue([failure(3, 'payment'), failure(2, 'invoice'), failure(1, 'invoice')]);
    renderList();
    const panel = await attentionPanel();
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);

    await userEvent.click(within(panel).getByRole('button', { name: 'Show payments problems (1)' }));
    const items = within(panel).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Skipped payment 3');
  });

  it('pages recent activity too, so a long log does not stretch the page', async () => {
    syncLog.mockResolvedValue(Array.from({ length: ACTIVITY_PAGE_SIZE + 3 }, (_, i) => success(100 - i)));
    renderList();
    await screen.findAllByRole('listitem'); // the loading state carries the same region name
    const panel = screen.getByRole('region', { name: 'QuickBooks recent activity' });
    expect(within(panel).getAllByRole('listitem')).toHaveLength(ACTIVITY_PAGE_SIZE);
    await userEvent.click(within(panel).getByRole('button', { name: 'Next page of activity' }));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);
  });

  it('omits the problems panel when nothing needs attention', async () => {
    syncLog.mockResolvedValue([success(1)]);
    renderList();
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('region', { name: 'QuickBooks items needing attention' })).not.toBeInTheDocument();
  });

  it('does not list a failure that was already cleared', async () => {
    syncLog.mockResolvedValue([{ ...failure(2, 'invoice'), dismissed: true }]);
    renderList();
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('region', { name: 'QuickBooks items needing attention' })).not.toBeInTheDocument();
  });

  it('asks before clearing, then clears and reloads the log', async () => {
    syncLog.mockResolvedValue([failure(2, 'invoice'), failure(1, 'payment')]);
    clearAttention.mockResolvedValue(undefined);
    renderList();
    const panel = await attentionPanel();

    await userEvent.click(within(panel).getByRole('button', { name: 'Clear all 2 problems' }));
    expect(clearAttention).not.toHaveBeenCalled();
    await userEvent.click(within(panel).getByRole('button', { name: 'Confirm: clear 2 problems' }));
    await waitFor(() => expect(clearAttention).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(syncLog).toHaveBeenCalledTimes(2));
  });

  it('backs out of clearing without touching anything', async () => {
    syncLog.mockResolvedValue([failure(1, 'invoice')]);
    renderList();
    const panel = await attentionPanel();
    await userEvent.click(within(panel).getByRole('button', { name: 'Clear all 1 problems' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Keep the problems' }));
    expect(clearAttention).not.toHaveBeenCalled();
    expect(within(panel).getByRole('button', { name: 'Clear all 1 problems' })).toBeInTheDocument();
  });

  it('offers no Clear to someone without Integration Configure', async () => {
    hasPermission.mockReturnValue(false);
    syncLog.mockResolvedValue([failure(1, 'invoice')]);
    renderList();
    const panel = await attentionPanel();
    expect(within(panel).queryByRole('button', { name: /Clear all/ })).not.toBeInTheDocument();
  });
});
