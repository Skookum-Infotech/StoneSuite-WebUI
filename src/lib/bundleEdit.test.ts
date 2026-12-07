import { describe, it, expect } from 'vitest';
import { buildBundleUpdate, bundleCodeLock, bundleDeleteBlock } from './bundleEdit';
import type { Bundle } from '@/types/inventory';

const BUNDLE: Bundle = {
  id: 'b-7', code: 'BDL-0007', status: 'open', warehouseId: 3,
  vendorId: 12, supplierCode: 'SUP-9', receivedAt: '2026-11-02',
  inventoryItemId: 'item-1', binId: 'bin-1',
  memberCount: 0, totalArea: 0, createdAt: '', updatedAt: '',
};

describe('buildBundleUpdate', () => {
  it('resends the fields the dialog does not edit and omits item and bin', () => {
    const payload = buildBundleUpdate(BUNDLE, { code: ' BDL-0008 ', blockId: 'BLK', lot: 'L2', notes: 'hi' });

    expect(payload).toEqual({
      code: 'BDL-0008', blockId: 'BLK', lot: 'L2', notes: 'hi', warehouseId: 3,
      vendorId: 12, supplierCode: 'SUP-9', receivedAt: '2026-11-02',
    });
  });

  it('sends empty values for a bundle with no vendor or received date', () => {
    const bare = { ...BUNDLE, vendorId: undefined, supplierCode: undefined, receivedAt: undefined };

    expect(buildBundleUpdate(bare, { code: 'A', blockId: '', lot: '', notes: '' })).toMatchObject({
      vendorId: null, supplierCode: '', receivedAt: null,
    });
  });
});

describe('bundleCodeLock', () => {
  it.each([
    ['open', 0, false],
    ['open', 2, true],
    ['sealed', 0, true],
    ['sealed', 2, true],
    ['open', undefined, true],
  ])('%s bundle with %s slabs: locked = %s', (status, slabs, locked) => {
    expect(Boolean(bundleCodeLock(status, slabs))).toBe(locked);
  });
});

describe('bundleDeleteBlock', () => {
  it.each([
    ['open', 0, false],
    ['open', 2, true],
    ['open', undefined, true],
    ['sealed', 0, true],
    ['broken', 0, false],
    ['broken', undefined, false],
  ])('%s bundle with %s slabs: blocked = %s', (status, slabs, blocked) => {
    expect(Boolean(bundleDeleteBlock(status, slabs))).toBe(blocked);
  });
});
