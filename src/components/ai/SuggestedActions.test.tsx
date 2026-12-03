import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/services/proposedActionService', () => ({
  proposedActionService: { list: vi.fn(), get: vi.fn(), confirm: vi.fn(), cancel: vi.fn() },
}));

import { AssistantTurn } from './AssistantTurn';
import { proposedActionService } from '@/services/proposedActionService';
import { makeProposedAction } from '@/test/proposedActionFixtures';
import type { ProposedAction } from '@/types/proposedAction';

const service = vi.mocked(proposedActionService);

const po = makeProposedAction({
  id: 'po-1',
  resource: 'purchase_order',
  preview: {
    title: 'Create draft purchase order for MSI Surfaces',
    summary: 'New draft purchase order',
    fields: [{ label: 'Vendor', value: 'MSI Surfaces' }, { label: 'Lines', value: '3' }],
  },
});
const task = makeProposedAction({
  id: 'task-1',
  resource: 'crm_activity',
  preview: {
    title: "Log task 'Follow up on Q-1001'",
    summary: 'New task for Hartman Homes',
    fields: [{ label: 'Subject', value: 'Follow up on Q-1001' }],
  },
});

function httpError(status: number): AxiosError {
  const err = new AxiosError('Request failed');
  err.response = { status, data: { success: false, message: 'nope' } } as never;
  return err;
}

function renderTurn(ids: string[] | undefined) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  const ui = (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AssistantTurn turn={{ id: 't', question: 'q', answer: 'Prepared.', proposalIds: ids }} onRetry={vi.fn()} busy={false} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { ui, ...render(ui) };
}

beforeEach(() => {
  vi.clearAllMocks();
  const byId: Record<string, ProposedAction> = { 'po-1': po, 'task-1': task };
  service.get.mockImplementation((id) => Promise.resolve(byId[id]));
});

describe('suggested actions under an answer', () => {
  it('shows nothing for an ordinary answer', () => {
    renderTurn(undefined);
    expect(screen.queryByRole('list', { name: 'Suggested actions' })).not.toBeInTheDocument();
  });

  it('confirms only the chosen one, links the new order, and does not reload the rest', async () => {
    service.confirm.mockResolvedValue({
      action: { ...po, status: 'confirmed', resultRef: { resource: 'purchase_order', recordId: 'rec-9', label: 'MSI Surfaces' } },
      replayed: false,
      message: '',
    });
    const { unmount, ui } = renderTurn(['po-1', 'task-1']);
    await userEvent.click(await screen.findByRole('button', { name: /^Confirm: Create draft purchase order/ }));

    expect(await screen.findByRole('link', { name: 'Open purchase order' })).toHaveAttribute('href', '/purchases/purchase_order/rec-9');
    expect(service.confirm.mock.calls).toEqual([['po-1']]);
    expect(screen.getByRole('button', { name: /^Confirm: Log task/ })).toBeEnabled();
    expect(service.get).toHaveBeenCalledTimes(2);

    // Closing and reopening the panel remounts the rows: still confirmed.
    unmount();
    render(ui);
    expect(await screen.findByText('Created.')).toBeInTheDocument();
  });

  it('cancels a suggestion', async () => {
    service.cancel.mockResolvedValue({ ...task, status: 'cancelled' });
    renderTurn(['task-1']);
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel: Log task/ }));
    expect(await screen.findByText('Cancelled.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Confirm/ })).not.toBeInTheDocument();
  });

  it('says so when a suggestion expired before it was confirmed', async () => {
    service.confirm.mockRejectedValue(httpError(410));
    service.get.mockResolvedValueOnce(task).mockResolvedValue({ ...task, status: 'expired' });
    renderTurn(['task-1']);
    await userEvent.click(await screen.findByRole('button', { name: /^Confirm/ }));
    expect(await screen.findByText(/^Expired\./)).toBeInTheDocument();
  });

  it('shows a permission error and keeps the buttons', async () => {
    service.confirm.mockRejectedValue(httpError(403));
    renderTurn(['task-1']);
    await userEvent.click(await screen.findByRole('button', { name: /^Confirm/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission');
    expect(screen.getByRole('button', { name: /^Confirm/ })).toBeEnabled();
  });

  it('one that is gone does not hide the others', async () => {
    service.get.mockImplementation((id) => (id === 'po-1' ? Promise.reject(httpError(404)) : Promise.resolve(task)));
    renderTurn(['po-1', 'task-1']);
    const list = screen.getByRole('list', { name: 'Suggested actions' });
    expect(await within(list).findByText('This action is no longer available.')).toBeInTheDocument();
    expect(await within(list).findByText('New task for Hartman Homes')).toBeInTheDocument();
  });
});
