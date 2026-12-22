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

test('an example someone changed is never replaced; a missing or untouched older one is', () => {
  const fresh = { createdAt: 200 };
  assert.equal(needsExample(undefined, fresh), true);
  assert.equal(needsExample({ createdAt: 100, updatedAt: 100 }, fresh), true);
  assert.equal(needsExample({ createdAt: 200, updatedAt: 200 }, fresh), false);
  assert.equal(needsExample({ createdAt: 100, updatedAt: 150 }, fresh), false);
});
