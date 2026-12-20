// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { climb, groundDistance, keyClimb, nextStop, pitchFor } from './heightStick.ts';

const STOPS = [0.9, 3.4, 4.2, 5.2, 20, 50, 150];

test('arrows step one stop at a time, and stop at the ends', () => {
  assert.equal(nextStop(STOPS, 5.2, 1), 20);
  assert.equal(nextStop(STOPS, 20, 1), 50);
  assert.equal(nextStop(STOPS, 50, 1), 150);
  assert.equal(nextStop(STOPS, 150, 1), 150);
  assert.equal(nextStop(STOPS, 5.2, -1), 4.2);
  assert.equal(nextStop(STOPS, 0.9, -1), 0.9);
  // Between stops, go to the nearest one in that direction.
  assert.equal(nextStop(STOPS, 30, 1), 50);
  assert.equal(nextStop(STOPS, 30, -1), 20);
});

test('holding the knob rises, sinks, and stays inside the range', () => {
  assert.equal(climb(5, 0, 0.1, 0.5, 150), 5);
  assert.ok(climb(5, 1, 0.1, 0.5, 150) > 5);
  assert.ok(climb(5, -1, 0.1, 0.5, 150) < 5);
  // A light push moves slower than a full one.
  assert.ok(climb(5, 0.3, 0.1, 0.5, 150) < climb(5, 1, 0.1, 0.5, 150));
  // Clamped at both ends.
  assert.equal(climb(149, 1, 2, 0.5, 150), 150);
  assert.equal(climb(0.6, -1, 2, 0.5, 150), 0.5);
  // Full push from standing reaches bird's-eye height in a few seconds.
  let h = 5.2;
  let t = 0;
  while (h < 150 && t < 10) {
    h = climb(h, 1, 1 / 60, 0.5, 150);
    t += 1 / 60;
  }
  assert.ok(t > 2 && t < 5, `took ${t.toFixed(1)} s`);
});

test('rising keeps the same ground spot in view, so Sky looks down at the field', () => {
  // Standing and looking level: the spot is mid-field.
  const d = groundDistance(5.2, 0);
  assert.equal(d, 80);
  const sky = pitchFor(150, d);
  assert.ok(sky < -1 && sky > -1.45, `sky pitch ${sky}`);
  // Round trip: the spot stays put.
  assert.ok(Math.abs(groundDistance(150, sky) - d) < 1e-9);
  // Looking at a near spot from up high keeps it near.
  assert.equal(groundDistance(50, pitchFor(50, 30)), 30);
});

test('E rises and C sinks, like W A S D; both or neither stays put', () => {
  assert.equal(keyClimb(new Set(['e'])), 1);
  assert.equal(keyClimb(new Set(['c'])), -1);
  assert.equal(keyClimb(new Set(['e', 'c'])), 0);
  assert.equal(keyClimb(new Set(['w', 'a'])), 0);
  // Held E from prone keeps climbing even in tiny frame steps (the unrounded height is kept).
  let h = 0.9;
  for (let i = 0; i < 60; i++) h = climb(h, keyClimb(new Set(['e'])), 1 / 60, 0.5, 150);
  assert.ok(h > 1.5, `rose to ${h}`);
});
