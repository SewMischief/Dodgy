// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BALL_SPEED, DRAG, MAX_LOFT, SPREAD, aimElevation, gauss, heightAt, hitBody, reach } from './shot.ts';

test('a paintball leaves at about 300 ft/s', () => {
  assert.equal(BALL_SPEED, 300);
});

test('the farthest shot (15° up, from gun height) lands about 280 ft away', () => {
  const r = reach(MAX_LOFT, 4);
  assert.ok(r > 260 && r < 300, `farthest ${r.toFixed(1)} ft`);
});

test('drag matches a real chronograph test: about 206 ft/s at 50 ft', () => {
  // Speed after flying x feet flat is about v0·e^(-DRAG·x). Measured: 290.5 ft/s at the barrel, 205.7 ft/s at 50 ft.
  const v50 = 290.5 * Math.exp(-DRAG * 50);
  assert.ok(Math.abs(v50 - 205.7) < 3, `${v50.toFixed(0)} ft/s at 50 ft`);
});

test('a flat shot from 4 ft lands about 110 ft away', () => {
  const r = reach(0, 4);
  assert.ok(r > 100 && r < 120, `flat shot lands at ${r.toFixed(1)} ft`);
});

test('a break shot from a 5 ft barrel lands 155 ft away at about 2° up', () => {
  const e = aimElevation(155, -5);
  const deg = (e * 180) / Math.PI;
  assert.ok(deg > 1 && deg < 2.5, `${deg.toFixed(2)}°`);
});

test('aimElevation lands shots on the spot at 50, 100, and 150 ft', () => {
  for (const d of [50, 100, 150]) {
    const e = aimElevation(d, -4);
    assert.ok(Math.abs(heightAt(e, d) + 4) < 0.15, `at ${d} ft`);
  }
});

test('never lofts more than 15°, even past reach', () => {
  assert.equal(aimElevation(400, -4), MAX_LOFT);
  assert.ok(aimElevation(250, 10) <= MAX_LOFT);
});

test('spread: about 1 ft across at 50 ft and 2 ft across at 100 ft', () => {
  // A fixed random sequence, so the test always sees the same shots.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const within = (dist: number, across: number) => {
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      const dx = gauss(rand) * SPREAD * dist;
      const dy = gauss(rand) * SPREAD * dist;
      if (Math.hypot(dx, dy) <= across / 2) n++;
    }
    return n / 4000;
  };
  const at50 = within(50, 1);
  const at100 = within(100, 2);
  assert.ok(at50 > 0.92 && at50 < 0.97, `${(at50 * 100).toFixed(1)}% inside 1 ft at 50 ft`);
  assert.ok(at100 > 0.92 && at100 < 0.97, `${(at100 * 100).toFixed(1)}% inside 2 ft at 100 ft`);
});

test('hitBody: a ball through a standing body hits, one passing beside it misses', () => {
  const body = { ax: 0, ay: 0.5, az: 0, bx: 0, by: 5.5, bz: 0, r: 0.9 };
  assert.ok(hitBody(-5, 4, 0, 5, 4, 0, body) > 0.4);
  assert.equal(hitBody(-5, 4, 2, 5, 4, 2, body), -1);
  // Over the head.
  assert.equal(hitBody(-5, 7, 0, 5, 7, 0, body), -1);
  // A short step that stops before the body.
  assert.equal(hitBody(-5, 4, 0, -3, 4, 0, body), -1);
});
