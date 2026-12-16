import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heatColor, shooters } from './laneLook.ts';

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
