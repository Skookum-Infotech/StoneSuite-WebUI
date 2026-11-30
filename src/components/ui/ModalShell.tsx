import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';

type ModalShellProps = Omit<ComponentPropsWithoutRef<'div'>, 'onClick'> & {
  /** Runs when the backdrop itself is clicked, never for a click inside it. */
  onDismiss: () => void;
  /**
   * Also dismiss on Escape. For a dialog that does not use useModalDialog,
   * which already handles it; never set both.
   */
  closeOnEscape?: boolean;
};

/**
 * The full-screen overlay behind a hand-rolled modal or drawer. A mouse click
 * on the backdrop dismisses it; keyboard users dismiss with Escape, which
 * useModalDialog provides. Keeping the click here, and out of each dialog's
 * markup, leaves the dialogs free of mouse-only handlers on static elements.
 */
export function ModalShell({ onDismiss, closeOnEscape = false, ...props }: ModalShellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    const backdrop = ref.current;
    if (!backdrop) return;
    function handleClick(e: MouseEvent) {
      if (e.target === backdrop) dismissRef.current();
    }
    backdrop.addEventListener('click', handleClick);
    return () => backdrop.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    if (!closeOnEscape) return;
    function handleKey(e: KeyboardEvent) {
      // A popover open inside the dialog consumes its own Escape first.
      if (e.key === 'Escape' && !e.defaultPrevented) dismissRef.current();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [closeOnEscape]);

  return <div ref={ref} {...props} />;
}
