// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NXL_2026_LAYOUTS } from './nxlLayouts.ts';
import { mirrorHalf } from './mirror.ts';

const KIT = ['can', 'pin', 'wedge', 'brick', 'giantbrick', 'giantwedge', 'clover', 'dorito', 'babydorito', 'snake', 'miniwall', 'temple', 'maya', 'cake', 'tallcake'];

test('a bunker off the 50 gets a mirrored twin; one on the 50 does not', () => {
  const [a, b, c] = mirrorHalf([['dorito', 30, 18, 270], ['clover', 75, 16, 0]], 'p');
  assert.deepEqual(b, { id: 'p1', typeId: 'dorito', x: 120, y: 18, rot: 270, orientation: 'upright', flip: true, twinId: 'p0' });
  assert.equal(a.twinId, 'p1');
  assert.deepEqual(c, { id: 'p2', typeId: 'clover', x: 75, y: 16, rot: 0, orientation: 'upright' });
});

for (const n of NXL_2026_LAYOUTS) {
  test(`${n.name}: kit bunkers on the field, with its place and dates`, () => {
    const bunkers = mirrorHalf(n.half, n.id + '-');
    assert.ok(bunkers.length > 30);
    assert.equal(new Set(bunkers.map((b) => b.id)).size, bunkers.length);
    for (const b of bunkers) {
      assert.ok(KIT.includes(b.typeId), b.typeId);
      assert.ok(b.x > 0 && b.x < 150 && b.y > 0 && b.y < 120, `${b.typeId} at ${b.x}, ${b.y}`);
    }
    assert.ok(n.name.endsWith('2026') && n.event.place && n.event.start! < n.event.end!);
  });
}
