import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock } from './clock.ts';

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);
/** One round trip: sent at this device's `at`, up and down the line in `up` and `down` milliseconds, to a room whose clock is `ahead`. */
const trip = (c: Clock, at: number, up: number, down: number, ahead: number) => c.add(at, at + up + ahead, at + up + down);

test('it isn’t ready until five round trips', () => {
  const c = new Clock();
  for (let i = 0; i < 4; i++) trip(c, i * 100, 20, 20, 5000);
  assert.equal(c.ready, false);
  trip(c, 400, 20, 20, 5000);
  assert.equal(c.ready, true);
  near(c.at(1000), 6000, 1e-9);
});

test('the fastest trip is the one it goes by', () => {
  const c = new Clock();
  [[90, 20], [60, 300], [11, 12], [200, 20], [45, 20]].forEach(([u, d], i) => trip(c, i * 400, u, d, 777));
  near(c.at(3000), 3777, 0.51);
  assert.equal(c.trip, 23);
});

test('a small correction is eased in: time never jumps, stops, or runs backward', () => {
  const c = new Clock();
  for (let i = 0; i < 5; i++) trip(c, i * 100, 60, 20, 1000); // 20 ms too far ahead
  c.at(1000);
  for (let i = 0; i < 3; i++) trip(c, 1000 + i, 5, 5, 1000);
  let was = c.at(1100);
  assert.ok(was > 2115, 'it isn’t put right at once');
  for (let t = 1110; t <= 5000; t += 10) {
    const now = c.at(t);
    near(now - was, 10, 0.11);
    was = now;
  }
  near(was, 6000, 0.01);
});

test('far off, it’s put right at once', () => {
  const c = new Clock();
  for (let i = 0; i < 5; i++) trip(c, i * 100, 20, 20, 1000);
  c.at(600);
  for (let i = 0; i < 5; i++) trip(c, 90_000 + i * 100, 20, 20, 9000); // the phone slept, and its clock stopped
  near(c.at(91_000), 100_000, 1e-9);
});

test('an old trip stops counting after a minute, so a clock that drifts is followed', () => {
  const c = new Clock();
  for (let i = 0; i < 5; i++) trip(c, i * 100, 2, 2, 1000);
  for (let t = 5000; t <= 120_000; t += 5000) { trip(c, t, 20, 20, 1000 + t / 2000); c.at(t); }
  near(c.at(120_000), 120_000 + 1060, 32);
});
