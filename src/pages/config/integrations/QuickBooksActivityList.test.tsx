import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ATTENTION_PREVIEW_COUNT } from '@/lib/quickbooksQuery';
import type { QuickBooksLogEntry } from '@/types/quickbooks';
import { QuickBooksActivityList } from './QuickBooksActivityList';

const { syncLog } = vi.hoisted(() => ({ syncLog: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { syncLog } }));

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

function renderList() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <QuickBooksActivityList />
    </QueryClientProvider>,
  );
}

describe('QuickBooksActivityList needs attention', () => {
  beforeEach(() => {
    syncLog.mockReset();
  });

  it('caps a long list and reveals the rest on request', async () => {
    const total = ATTENTION_PREVIEW_COUNT + 4;
    syncLog.mockResolvedValue(Array.from({ length: total }, (_, i) => failure(total - i, 'invoice')));
    renderList();
    const panel = await screen.findByRole('region', { name: 'QuickBooks items needing attention' });
    expect(within(panel).getAllByRole('listitem')).toHaveLength(ATTENTION_PREVIEW_COUNT);

    await userEvent.click(within(panel).getByRole('button', { name: `Show all ${total}` }));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(total);
    expect(within(panel).getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('filters the problems by entity type', async () => {
    syncLog.mockResolvedValue([failure(3, 'payment'), failure(2, 'invoice'), failure(1, 'invoice')]);
    renderList();
    const panel = await screen.findByRole('region', { name: 'QuickBooks items needing attention' });
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);

    await userEvent.click(within(panel).getByRole('button', { name: 'Show payments problems (1)' }));
    const items = within(panel).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Skipped payment 3');
  });

  it('omits the panel when nothing needs attention', async () => {
    syncLog.mockResolvedValue([
      { id: 1, entityType: 'customer', direction: 'push', status: 'ok', message: 'Sent X', createdAt: '2026-12-01T08:00:00Z' },
    ]);
    renderList();
    expect(await screen.findByRole('region', { name: 'QuickBooks recent activity' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'QuickBooks items needing attention' })).not.toBeInTheDocument();
  });
});
