import { BUNDLE_OPEN, BUNDLE_SEALED, type Bundle, type BundleInput } from '@/types/inventory';

/** The fields the Edit dialog lets a user change. */
export type BundleEdits = {
  code: string;
  blockId: string;
  lot: string;
  notes: string;
};

// PATCH writes every field as sent, so the ones the dialog doesn't offer
// (vendor, supplier code, received date) are resent or they would be erased.
// Item and bin are left out on purpose: omitted means "untouched".
export function buildBundleUpdate(bundle: Bundle, edits: BundleEdits): BundleInput {
  return {
    code: edits.code.trim(),
    blockId: edits.blockId.trim(),
    lot: edits.lot.trim(),
    notes: edits.notes.trim(),
    warehouseId: bundle.warehouseId,
    vendorId: bundle.vendorId ?? null,
    supplierCode: bundle.supplierCode ?? '',
    receivedAt: bundle.receivedAt ?? null,
  };
}

// `slabCount` is every slab on the bundle's member list (consumed and scrapped
// included, as the server counts them), or undefined while that list is unknown.

/** Why the code can't be edited, or undefined when it can. */
export function bundleCodeLock(status: string, slabCount?: number): string | undefined {
  if (slabCount === undefined) return 'Checking for attached slabs…';
  if (slabCount > 0) return "The code is printed on each slab's record, so it can't change while slabs are attached.";
  if (status === BUNDLE_SEALED) return "A sealed bundle's code can't change.";
  return undefined;
}

/** Why the bundle can't be deleted, or undefined when it can. */
export function bundleDeleteBlock(status: string, slabCount?: number): string | undefined {
  if (status === BUNDLE_SEALED) return 'Break this bundle before deleting it.';
  if (status !== BUNDLE_OPEN) return undefined;
  if (slabCount === undefined) return 'Checking for attached slabs…';
  if (slabCount > 0) return 'Remove its slabs before deleting it.';
  return undefined;
}
