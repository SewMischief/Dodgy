import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backSide } from './backSide.ts';

/** Where the back ends up on the field, from the bunker's middle. */
const onField = (x: number, rot: number, flip: boolean, hl: number, hw: number) => {
  const [lx, ly0] = backSide(x, rot, flip, hl, hw);
  const ly = flip ? -ly0 : ly0;
  const a = (rot * Math.PI) / 180;
  return [lx * Math.cos(a) - ly * Math.sin(a), lx * Math.sin(a) + ly * Math.cos(a)].map((v) => Math.round(v * 100) / 100 + 0);
};

test('the back faces your own back line on both halves (wedges, big brick, and mini wall faced a sideline)', () => {
  // A new big brick: turned 90, its long side across the field. 120 with flip is a mirrored twin.
  assert.deepEqual(onField(30, 90, false, 5, 3), [-3, 0]);
  assert.deepEqual(onField(120, 90, true, 5, 3), [3, 0]);
  assert.deepEqual(onField(120, 90, false, 5, 3), [3, 0]);
});

test('it holds on the far half for bunkers that start unturned (mini brick, temples, and start box faced the 50)', () => {
  assert.deepEqual(onField(30, 0, false, 2, 3), [-2, 0]);
  assert.deepEqual(onField(120, 0, false, 2, 3), [2, 0]);
  assert.deepEqual(onField(120, 180, true, 2, 3), [2, 0]);
});

test('however it is turned, the back points toward the back line; at 45 degrees it is the wide side', () => {
  for (const x of [30, 120]) for (const flip of [false, true]) for (let rot = 0; rot < 360; rot += 15) {
    const [bx] = onField(x, rot, flip, 5, 3);
    assert.ok(x < 75 ? bx < 0 : bx > 0, `${x} ${rot} ${flip}`);
    if (rot % 90 === 45) assert.equal(Math.hypot(...backSide(x, rot, flip, 5, 3)), 3);
  }
});
