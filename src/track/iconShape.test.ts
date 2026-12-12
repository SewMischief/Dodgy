// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARROW, ARROW_40, CHEVRONS, POINT, R, iconName, iconPlan } from './iconShape.ts';

const pairs = (a: number[]) => a.reduce<Array<[number, number]>>((o, v, i) => (i % 2 ? (o[o.length - 1][1] = v, o) : [...o, [v, 0]]), []);
const tip = POINT[2];

test('unknown direction is a plain circle; a known one is a single point', () => {
  assert.deepEqual(iconPlan(undefined, 0), { solid: [], shooting: false });
  assert.deepEqual(iconPlan(Math.PI / 2, 0, undefined, true), { solid: [90], shooting: true });
});

test('splits sit 37.5 degrees each side of up field, strong side on the player\'s left or right', () => {
  assert.deepEqual(iconPlan(undefined, 0, '50').solid, [-37.5, 37.5]);
  const p80 = iconPlan(undefined, 0, '80L');
  assert.deepEqual(p80.solid, [-37.5]);
  assert.deepEqual(p80.weak, { deg: 37.5, opacity: 0.3, arrow: false });
  const p60 = iconPlan(undefined, 180, '60R');
  // Facing left (180), the player's right is up the screen (180 + 37.5, y points down).
  assert.deepEqual(p60.solid, [217.5]);
  assert.deepEqual(p60.weak, { deg: 142.5, opacity: 0.65, arrow: true });
  // A split replaces the single facing and the shooting chevrons.
  assert.equal(iconPlan(1, 0, '60L', true).shooting, false);
});

test('names: the typed display name, else a "nickname", else the last name', () => {
  assert.equal(iconName('Joel Eaton'), 'Eaton');
  assert.equal(iconName('Timothy "Rainey" Stanczak'), 'Rainey');
  assert.equal(iconName('Ken Griffey Jr.'), 'Griffey');
  assert.equal(iconName('Blake Yarber', 'Blake'), 'Blake');
  assert.equal(iconName('Blake Yarber', '  '), 'Yarber');
});

test('the inset arrows sit inside the point, short of the tip, and behind it reach the circle', () => {
  for (const a of [ARROW, ARROW_40]) {
    const pts = pairs(a);
    for (const [x, y] of pts) {
      assert.ok(Math.hypot(x, y) >= R - 1e-6, 'never inside the circle');
      assert.ok(x < tip, 'short of the tip');
    }
    // Mirror image top to bottom.
    const ys = pts.map(([, y]) => y).sort((p, q) => p - q);
    assert.ok(Math.abs(ys[0] + ys[ys.length - 1]) < 1e-6);
  }
  // The 60/40 arrow is smaller than the full one.
  const maxX = (a: number[]) => Math.max(...pairs(a).map(([x]) => x));
  assert.ok(maxX(ARROW_40) < maxX(ARROW));
});

test('shooting chevrons sit outside the point, the outer one further out', () => {
  const [inner, outer] = CHEVRONS.map((c) => Math.max(...pairs(c).map(([x]) => x)));
  assert.ok(inner > tip && outer > inner);
});
