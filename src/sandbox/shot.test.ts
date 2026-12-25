// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BALL_SPEED, DRAG, MAX_LOFT, SPREAD, aimElevation, bodyUnderAim, gauss, heightAt, hitBody, reach } from './shot.ts';
import { aim, dragK } from '../physics/ballistics.ts';

test('a paintball leaves at about 300 ft/s', () => {
  assert.equal(BALL_SPEED, 300);
});

test('Play uses the deck\'s drag (3 g .685, 70°F, sea level)', () => {
  assert.equal(DRAG, dragK());
  assert.ok(Math.abs(DRAG - 0.0072081) < 1e-6);
});

test('Play aims the same as the deck: 5 ft shooting height to a 3.5 ft target', () => {
  for (const d of [50, 100, 150, 200]) {
    const deck = aim(BALL_SPEED, DRAG, d, { target: 3.5, height: 5 })!;
    const play = (aimElevation(d, -1.5) * 180) / Math.PI;
    assert.ok(Math.abs(play - deck) < 0.02, `${d} ft: Play ${play.toFixed(3)}° vs deck ${deck.toFixed(3)}°`);
  }
});

test('a level shot from 5 ft reaches the ground at about 120 ft; the 15° limit reaches about 260 ft', () => {
  const flat = reach(0, 5);
  const far = reach(MAX_LOFT, 5);
  assert.ok(flat > 100 && flat < 140, `level shot lands at ${flat.toFixed(1)} ft`);
  assert.ok(far > 250 && far < 275, `15° shot lands at ${far.toFixed(1)} ft`);
});

test('aimElevation lands shots on the spot at 50 and 100 ft', () => {
  for (const d of [50, 100, 150]) {
    const e = aimElevation(d, -4);
    assert.ok(Math.abs(heightAt(e, d) + 4) < 0.15, `at ${d} ft`);
  }
});

test('past reach it aims at the 15° limit, never higher', () => {
  assert.equal(aimElevation(400, -4), MAX_LOFT);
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

test('bodyUnderAim: the crosshair picks the nearest body it is on, not what is behind it', () => {
  const at = (x: number, z = 0) => ({ ax: x, ay: 0.6, az: z, bx: x, by: 5.7, bz: z, r: 0.85 });
  const eye = { x: 0, y: 4, z: 0 };
  const ahead = { x: 1, y: 0, z: 0 };
  assert.ok(Math.abs(bodyUnderAim(eye, ahead, 150, [at(90), at(60)]) - 60) < 0.01);
  // Beside the crosshair, or behind the bunker the crosshair is on: nobody.
  assert.equal(bodyUnderAim(eye, ahead, 150, [at(60, 3)]), -1);
  assert.equal(bodyUnderAim(eye, ahead, 40, [at(60)]), -1);
});
