import { useState } from 'react';

interface EditVersionOptions {
  /** `recordVersion` of the record as last fetched; background reloads move it. */
  version: number | undefined;
  /** True once the form holds unsaved edits. */
  isEditing: boolean;
  /** The version carried across an "Add to Inventory" round trip. */
  restoredVersion?: number;
}

export interface EditVersion {
  /** Send as `expectedVersion` when saving. */
  expectedVersion: number | undefined;
  /** The version the unsaved edits were made against (undefined while the form
   *  is untouched). Stash this with the draft. */
  editingVersion: number | undefined;
  /** Call with the `recordVersion` returned by the user's own change to the
   *  record (e.g. a status transition). */
  advance: (savedVersion: number | undefined) => void;
}

/**
 * Optimistic concurrency for an edit page.
 *
 * An untouched form mirrors the server, so its version does too. The first edit
 * pins the version the user is editing against: later background reloads never
 * move it, so saving over someone else's change is refused by the server.
 */
export function useEditVersion({ version, isEditing, restoredVersion }: EditVersionOptions): EditVersion {
  const [pinned, setPinned] = useState(restoredVersion);
  // The version the user's own change produced, ahead of the refetch.
  const [own, setOwn] = useState<number>();

  const latest = own !== undefined && version !== undefined ? Math.max(own, version) : version;

  // Adjusting state during render (not in an effect) so a save can never run
  // between the first edit and the pin.
  if (pinned === undefined && isEditing && latest !== undefined) setPinned(latest);

  const expectedVersion = pinned ?? latest;

  const advance = (savedVersion: number | undefined) => {
    // Exactly one ahead means nothing but the user's own change happened since
    // the version being edited. Any bigger jump includes someone else's save,
    // which must still surface as a conflict.
    if (expectedVersion === undefined || savedVersion !== expectedVersion + 1) return;
    setOwn(savedVersion);
    setPinned((prev) => (prev === undefined ? prev : savedVersion));
  };

  return { expectedVersion, editingVersion: pinned, advance };
}
