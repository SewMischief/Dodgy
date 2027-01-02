import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleLayouts, needsExample } from './examples.ts';

test('Field Day comes with World Cup 2026, fully built', () => {
  const [wc] = exampleLayouts();
  assert.equal(wc.name, 'World Cup 2026');
  assert.equal(wc.bunkers.length, 51);
  assert.ok(wc.bunkers.every((b) => b.set));
  const byId = new Map(wc.bunkers.map((b) => [b.id, b]));
  assert.equal(byId.size, 51);
  // Both sides match: every bunker off the 50 has its twin straight across.
  for (const b of wc.bunkers) {
    if (Math.abs(b.x - 75) < 0.5) continue;
    const t = byId.get(b.twinId!);
    assert.ok(t && t.typeId === b.typeId && Math.abs(t.x + b.x - 150) < 0.01 && Math.abs(t.y - b.y) < 0.01, `${b.typeId} at ${b.x}`);
  }
});

test('every 2026 NXL event is there, World Cup first, then the 1v1 one, with nothing but the bunkers and the event', () => {
  const all = exampleLayouts();
  assert.deepEqual(all.map((l) => l.name), ['World Cup 2026', 'Lonestar Open 2026', 'European Championships 2026', 'Midwest Open 2026', 'Mid-Atlantic Open 2026', 'Tampa Bay 2026', 'Hormesis 1v1 2023']);
  for (const l of all) {
    assert.ok(l.bunkers.length > (l.startBoxes ? 15 : 50) && l.bunkers.every((b) => b.set), l.name);
    // Field Day is for anyone: none of our names for bunkers, and no notes.
    for (const b of l.bunkers) assert.ok(!b.name && !b.name2 && !b.pub, `${l.name}: ${b.id}`);
    assert.deepEqual(Object.keys(l.event!).sort(), ['end', 'name', 'place', 'start']);
  }
});

test('an example someone changed is never replaced; a missing or untouched older one is', () => {
  const fresh = { createdAt: 200 };
  assert.equal(needsExample(undefined, fresh), true);
  assert.equal(needsExample({ createdAt: 100, updatedAt: 100 }, fresh), true);
  assert.equal(needsExample({ createdAt: 200, updatedAt: 200 }, fresh), false);
  assert.equal(needsExample({ createdAt: 100, updatedAt: 150 }, fresh), false);
});
