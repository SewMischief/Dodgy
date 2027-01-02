import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEEP } from './startBoxes.ts';
import { hormesis2023 } from './duelLayouts.ts';

test('Hormesis 2023 has the map’s 16 bunkers, between its start boxes and 40 ft across', () => {
  const l = hormesis2023();
  const { left, right } = l.startBoxes!;
  const count: Record<string, number> = {};
  for (const b of l.bunkers) {
    count[b.typeId] = (count[b.typeId] ?? 0) + 1;
    assert.ok(b.x > left.x + 2 && b.x < right.x - 2 && Math.abs(b.y - 60) < 20, `${b.typeId} at ${b.x}, ${b.y}`);
  }
  assert.deepEqual(count, { temple: 6, dorito: 4, cake: 5, tallcake: 1 });
  assert.equal(new Set(l.bunkers.map((b) => b.id)).size, 16);
});

test('its start boxes mirror across the 50, 80 ft from back to back', () => {
  const { left, right } = hormesis2023().startBoxes!;
  assert.equal(left.x + right.x, 150);
  assert.equal(Math.round(right.x - left.x + DEEP), 80);
  assert.ok(left.y === 60 && right.y === 60);
});
