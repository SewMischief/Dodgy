import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepFacing, longAxis } from './orientTurn.ts';

const rect = (w: number, h: number) => [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2];

test('long axis of an outline', () => {
  assert.equal(longAxis(rect(4, 2.5)), 0);
  assert.equal(longAxis(rect(2.5, 7)), 90);
  assert.equal(longAxis(rect(5, 5)), null);
});

// Goldy, Dec 20: the small brick turned 90° by itself going from lying down (2.5 x 7) to upright (4 x 2.5).
test('the small brick keeps its long side where it was when it stands up or lies down', () => {
  const lying = rect(2.5, 7);
  const upright = rect(4, 2.5);
  assert.equal(keepFacing(0, lying, upright), 90);
  assert.equal(keepFacing(90, upright, lying), 0);
  assert.equal(keepFacing(270, lying, upright), 0);
});

test('no extra turn when the long side already runs the same way, or the shape is round', () => {
  assert.equal(keepFacing(30, rect(10, 5.5), rect(5.3, 5.5)), 30);
  assert.equal(keepFacing(45, rect(4, 2), rect(7, 2.5)), 45);
});
