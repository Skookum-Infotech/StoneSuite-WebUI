import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProviderUnavailableNotice } from './ProviderUnavailableNotice';

describe('ProviderUnavailableNotice', () => {
  it('says the problem is on StoneSuite’s side and offers no reconnect', () => {
    render(<ProviderUnavailableNotice appName="QuickBooks" since="2026-12-11T10:00:00Z" />);
    const notice = screen.getByRole('status', { name: 'QuickBooks unavailable' });
    expect(notice).toHaveTextContent(/can't reach QuickBooks/);
    expect(notice).toHaveTextContent(/nothing to reconnect/);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
