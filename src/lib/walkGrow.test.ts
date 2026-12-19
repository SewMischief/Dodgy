import { test } from 'node:test';
import assert from 'node:assert/strict';
import { growOwner } from './walkGrow.ts';

const items = [{ key: 'names' }, { key: 'shot' }, { key: 'opps' }];

test('the Shot tile owns the shot controls', () => {
  assert.equal(growOwner({ items, extraName: 'shot' }), items[1]);
});

test('names match whatever their case (Opps)', () => {
  assert.equal(growOwner({ items, extraName: 'Opps' }), items[2]);
});

test('no name or no matching tile: nothing grows, the old layout stays', () => {
  assert.equal(growOwner({ items }), undefined);
  assert.equal(growOwner({ items, extraName: 'weather' }), undefined);
});
