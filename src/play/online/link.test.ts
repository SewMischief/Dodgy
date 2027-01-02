import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pause, untilReset } from './link.ts';

test('with no link it tries again at once, then less and less often, and once a minute after the first minute', () => {
  const l = Array.from({ length: 20 }, (_, n) => pause(n));
  assert.deepEqual(l.slice(0, 7), [250, 500, 1000, 2000, 4000, 8000, 8000]);
  const first = l.findIndex((ms) => ms === 60_000), before = l.slice(0, first).reduce((a, b) => a + b, 0);
  assert.ok(before > 45_000 && before < 75_000, `${before}`);
  assert.ok(l.slice(first).every((ms) => ms === 60_000));
});

test('past the day’s limit it waits for the next day, by the clock in London, and a little more', () => {
  assert.equal(untilReset(Date.parse('2027-01-02T23:59:00Z')), 65_000);
  assert.equal(untilReset(Date.parse('2027-01-03T00:00:00Z')), 86_405_000);
});
