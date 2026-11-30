import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Select } from './select';

/** The numeric level of an element's z- utility class. */
function level(el: Element): number {
  const match = /(?:^|\s)z-\[?(\d+)\]?(?:\s|$)/.exec(el.className);
  return match ? Number(match[1]) : 0;
}

describe('popover stacking', () => {
  // The highest level a dialog or drawer overlay uses.
  const DIALOG_LEVEL = 9999;

  it('opens a dropdown inside a dialog above the dialog overlay', async () => {
    const user = userEvent.setup();
    render(
      <div data-testid="overlay" className={`fixed inset-0 z-[${DIALOG_LEVEL}]`}>
        <Select value="" onChange={() => undefined} aria-label="Type">
          <option value="">Any</option>
          <option value="bank">Bank</option>
        </Select>
      </div>,
    );
    await user.click(screen.getByRole('combobox', { name: 'Type' }));

    const popup = screen.getByRole('listbox', { name: 'Type' }).closest('[data-slot="popover-content"]');
    expect(popup).not.toBeNull();
    // Portalled after the dialog, so an equal level is enough to sit on top.
    expect(level(popup as Element)).toBeGreaterThanOrEqual(DIALOG_LEVEL);
    expect(screen.getByTestId('overlay').contains(popup)).toBe(false);
  });
});
