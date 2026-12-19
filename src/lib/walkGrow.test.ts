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

import { mergeAdds } from './walkGrow.ts';

test('each + tile joins its Show tile; zone and names match too', () => {
  const show = { items: [{ key: 'bounce' }, { key: 'lane' }, { key: 'zones' }, { key: 'names' }, { key: 'shot' }] };
  const draw = { items: [{ key: 'add-bounce' }, { key: 'add-lane' }, { key: 'add-zone' }, { key: 'add-names' }] };
  const m = mergeAdds([show, draw, { items: [{ key: 'sun' }] }]);
  assert.equal(m.drawAt, 1);
  assert.deepEqual([...m.adds.keys()].map((i) => i.key), ['bounce', 'lane', 'zones', 'names']);
  assert.equal(m.adds.get(show.items[2]), draw.items[2]);
  assert.deepEqual(m.leftover, []);
});

test('while drawing (Done only) nothing merges and the section stays', () => {
  const m = mergeAdds([{ items: [{ key: 'bounce' }] }, { items: [{ key: 'done' }] }]);
  assert.equal(m.drawAt, -1);
  assert.equal(m.adds.size, 0);
});

test('a + with no Show tile is left over (still shown)', () => {
  const m = mergeAdds([{ items: [{ key: 'bounce' }] }, { items: [{ key: 'add-bounce' }, { key: 'add-x' }] }]);
  assert.deepEqual(m.leftover, [{ key: 'add-x' }]);
});

test('two tiles with one key: only the first gets the + (Bounce layer, not "Bounces <100")', () => {
  const layer = { key: 'bounce' };
  const extra = { key: 'bounce' };
  const m = mergeAdds([{ items: [layer, extra] }, { items: [{ key: 'add-bounce' }] }]);
  assert.ok(m.adds.has(layer));
  assert.ok(!m.adds.has(extra));
});
