import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HORMESIS_2023 as H } from './duelLayouts.ts';
import { mirrorHalf } from './mirror.ts';

test('Hormesis 2023 has the map’s 16 bunkers, all inside its own 80 by 40 ft', () => {
  const all = mirrorHalf(H.half, 'h-');
  const count: Record<string, number> = {};
  for (const b of all) {
    count[b.typeId] = (count[b.typeId] ?? 0) + 1;
    assert.ok(Math.abs(b.x - 75) < H.size.length / 2 && Math.abs(b.y - 60) < H.size.width / 2, `${b.typeId} at ${b.x}, ${b.y}`);
  }
  assert.deepEqual(count, { temple: 6, dorito: 4, cake: 5, tallcake: 1 });
  assert.equal(new Set(all.map((b) => b.id)).size, 16);
});
