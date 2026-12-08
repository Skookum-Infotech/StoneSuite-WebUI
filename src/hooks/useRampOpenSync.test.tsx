import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useRampOpenSync } from './useRampOpenSync';

const { pull } = vi.hoisted(() => ({ pull: vi.fn() }));
vi.mock('@/services/rampService', () => ({ rampService: { pull } }));

const loadBills = vi.fn();

function setup() {
  const qc = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const open = () =>
    renderHook(
      () => {
        useRampOpenSync();
        useQuery({ queryKey: ['vendor-bills'], queryFn: loadBills, staleTime: Infinity });
      },
      { wrapper },
    );
  return { qc, open };
}

const settled = (qc: QueryClient) => waitFor(() => expect(qc.isFetching()).toBe(0));

describe('useRampOpenSync', () => {
  beforeEach(() => {
    pull.mockReset();
    loadBills.mockReset().mockResolvedValue([]);
  });

  it('loads the bills again when something came in from Ramp', async () => {
    pull.mockResolvedValue(true);
    const { qc, open } = setup();
    open();
    await waitFor(() => expect(loadBills).toHaveBeenCalledTimes(2));
    await settled(qc);
    expect(pull).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nothing changed', async () => false],
    [
      'the look fails',
      async () => {
        throw new Error('boom');
      },
    ],
  ])('leaves the bills alone when %s', async (_name, answer) => {
    pull.mockImplementation(answer);
    const { qc, open } = setup();
    open();
    await settled(qc);
    expect(pull).toHaveBeenCalledTimes(1);
    expect(loadBills).toHaveBeenCalledTimes(1);
  });
});
