import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBack } from './back.ts';

test('the back bunkers, on World Cup 2026: home, Dallas, God, and alpha, and nothing on the way to the corners', () => {
  for (const [x, y, h] of [[11, 60, 6.2], [12, 35, 5.9], [12, 82, 5.1], [32, 50, 7.2]]) assert.ok(isBack(x, y, h), `${x}, ${y}`);
  for (const [x, y, h] of [[23, 23, 7], [22, 98, 5.1], [30, 99, 2.5], [38, 102, 6.2], [50, 14, 7]]) assert.ok(!isBack(x, y, h), `${x}, ${y}`);
});
