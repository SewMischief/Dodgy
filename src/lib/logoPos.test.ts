import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampOffset } from './logoPos.ts';

test('the Dodgy button stays on screen when dragged, and snaps home near the corner', () => {
  assert.deepEqual(clampOffset({ x: 5000, y: 5000 }, 393, 852), { x: 393 - 72, y: 852 - 72 });
  assert.deepEqual(clampOffset({ x: -40, y: -40 }, 393, 852), { x: 0, y: 0 });
  assert.deepEqual(clampOffset({ x: 10, y: 12 }, 393, 852), { x: 0, y: 0 }, 'close to home snaps back');
  assert.deepEqual(clampOffset({ x: 150.4, y: 300.6 }, 393, 852), { x: 150, y: 301 });
});
