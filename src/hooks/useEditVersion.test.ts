import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useEditVersion } from './useEditVersion';

interface Props { version: number | undefined; isEditing: boolean; restoredVersion?: number }

function setup(initialProps: Props) {
  return renderHook((props: Props) => useEditVersion(props), { initialProps });
}

describe('useEditVersion', () => {
  it('follows background reloads while the form is untouched', () => {
    const { result, rerender } = setup({ version: 3, isEditing: false });
    rerender({ version: 4, isEditing: false });
    expect(result.current.expectedVersion).toBe(4);
    expect(result.current.editingVersion).toBeUndefined();
  });

  it('keeps the version being edited across background reloads', () => {
    const { result, rerender } = setup({ version: 3, isEditing: false });
    rerender({ version: 3, isEditing: true });
    rerender({ version: 5, isEditing: true });
    expect(result.current.expectedVersion).toBe(3);
  });

  it('prefers the version restored with a stashed draft', () => {
    const { result } = setup({ version: 6, isEditing: true, restoredVersion: 3 });
    expect(result.current.expectedVersion).toBe(3);
  });

  it.each([
    { name: 'advances past the user’s own change', isEditing: true, saved: 4, expected: 4 },
    { name: 'advances before any edit, ahead of the refetch', isEditing: false, saved: 4, expected: 4 },
    { name: 'stays put when someone else saved in between', isEditing: true, saved: 5, expected: 3 },
    { name: 'stays put when no version comes back', isEditing: true, saved: undefined, expected: 3 },
  ])('$name', ({ isEditing, saved, expected }) => {
    const { result } = setup({ version: 3, isEditing });
    act(() => result.current.advance(saved));
    expect(result.current.expectedVersion).toBe(expected);
  });
});
