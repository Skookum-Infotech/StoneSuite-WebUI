import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';

import { ModalShell } from './ModalShell';

describe('ModalShell', () => {
  it('passes its attributes to the overlay', () => {
    render(<ModalShell role="dialog" aria-label="Sample" className="fixed inset-0" onDismiss={vi.fn()} />);
    const overlay = screen.getByRole('dialog', { name: 'Sample' });
    expect(overlay).toHaveClass('fixed', 'inset-0');
  });

  it('dismisses on a click on the backdrop itself', () => {
    const onDismiss = vi.fn();
    render(<ModalShell role="dialog" onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('dialog'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('ignores clicks inside it, including from a portal it renders', () => {
    const onDismiss = vi.fn();
    render(
      <ModalShell onDismiss={onDismiss}>
        <div><button type="button">Inside</button></div>
        {createPortal(<button type="button">Popover</button>, document.body)}
      </ModalShell>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Inside' }));
    fireEvent.click(screen.getByRole('button', { name: 'Popover' }));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it.each([
    ['dismisses on Escape when asked to', true, 1],
    ['leaves Escape alone otherwise', false, 0],
  ])('%s', (_name, closeOnEscape, calls) => {
    const onDismiss = vi.fn();
    render(<ModalShell closeOnEscape={closeOnEscape} onDismiss={onDismiss} />);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onDismiss).toHaveBeenCalledTimes(calls);
  });

  it('stops listening for Escape once closed', () => {
    const onDismiss = vi.fn();
    const { unmount } = render(<ModalShell closeOnEscape onDismiss={onDismiss} />);
    unmount();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('calls the handler from the latest render', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<ModalShell role="dialog" onDismiss={first} />);
    rerender(<ModalShell role="dialog" onDismiss={second} />);
    fireEvent.click(screen.getByRole('dialog'));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
