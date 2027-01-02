import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heatColor, laneLook, shooters } from './laneLook.ts';

test('heat map colors: teal where paint breaks, orange-red under 100 fps', () => {
  const [r1, g1] = heatColor(250);
  const [r2, g2] = heatColor(80);
  assert.ok(g1 > r1, 'fast is teal');
  assert.ok(r2 > g2, 'slow is orange-red');
  assert.ok(heatColor(280)[3] > heatColor(110)[3], 'stronger the faster');
});

test('one shooter spot per place, lanes only', () => {
  const s = shooters([
    { id: 'a', layer: 'lane', points: [6, 45, 60, 15] },
    { id: 'b', layer: 'lane', points: [6, 45, 115, 70] },
    { id: 'c', layer: 'bounce', points: [10, 10, 50, 50] },
    { id: 'd', layer: 'lane', points: [6, 78, 100, 108] },
  ]);
  assert.deepEqual(s, [[6, 45], [6, 78]]);
});

// Dodgy's do. Field Day's don't while it hides Weather, where the wind is set (Goldy, Jan 2; field/hides.test.ts).
test('lanes bend with the field wind', () => {
  const s = { personHeight: 6 } as Parameters<typeof laneLook>[0];
  const site = { on: '2026-12-26T14:00', north: 90, air: { tempF: 44, rh: 0.8, elevFt: 50, windMph: 11, windFrom: 200 } };
  assert.ok(laneLook(s, site).wind);
  assert.equal(laneLook(s).wind, null);
  for (const f of ['View3D', 'FieldCanvas']) assert.doesNotMatch(readFileSync(new URL(`../components/${f}.tsx`, import.meta.url), 'utf8'), /laneLook\([^)]*SOLO/);
});
