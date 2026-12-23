import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDLE_R, handleSpot } from './simHandles.ts';

const area = { left: 0, top: 100, right: 390, bottom: 800 };

test('Start stands up and left of its spot, Target up and right, off the spot itself', () => {
  assert.deepEqual(handleSpot('start', [200, 400], area), [156, 344]);
  assert.deepEqual(handleSpot('target', [200, 400], area), [260, 356]);
});

test('near an edge they switch sides and stay whole on screen, clear of the spot', () => {
  for (const end of ['start', 'target'] as const)
    for (let x = 0; x <= 390; x += 5)
      for (let y = 100; y <= 800; y += 5) {
        const h = handleSpot(end, [x, y], area)!;
        assert.ok(h[0] >= HANDLE_R && h[0] <= 390 - HANDLE_R && h[1] >= 100 + HANDLE_R && h[1] <= 800 - HANDLE_R, `${end} ${x},${y}`);
        assert.ok(Math.hypot(h[0] - x, h[1] - y) > HANDLE_R, `${end} covers ${x},${y}`);
      }
});

test('a spot off screen has no handle', () => {
  assert.equal(handleSpot('start', [-5, 400], area), null);
  assert.equal(handleSpot('target', [200, 60], area), null);
});
