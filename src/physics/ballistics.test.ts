import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MPH, dragK, shot } from './ballistics.ts';

// Rows of the deck's published data (docs/physics-deck/1-shot-data), which the app must keep matching.
const csv = (name: string) => {
  const [head, ...rows] = readFileSync(new URL(`../../docs/physics-deck/1-shot-data/${name}`, import.meta.url), 'utf8').trim().split('\n').map((l) => l.split(','));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};

test('drag factor matches the deck (3 g .685, 70°F, sea level)', () => {
  assert.ok(Math.abs(dragK() - 0.0072081) < 1e-6, String(dragK()));
});

test('every aimed shot in 1-shot-numbers.csv matches (aim, time, speed, peak)', () => {
  const rows = csv('1-shot-numbers.csv');
  assert.ok(rows.length >= 90);
  for (const r of rows) {
    const s = shot({ dist: +r.target_ft, grams: +r.ball_g, fps: +r.muzzle_fps });
    assert.ok(s, `${r.target_ft} ft ${r.ball_g} g ${r.muzzle_fps}`);
    assert.ok(Math.abs(s.aimDeg - +r.aim_up_deg) < 0.0005, `aim ${s.aimDeg} vs ${r.aim_up_deg}`);
    assert.ok(Math.abs(s.t - +r.flight_s) < 0.0005, `time ${s.t} vs ${r.flight_s}`);
    assert.ok(Math.abs(s.v - +r.arrives_fps) < 0.01, `speed ${s.v} vs ${r.arrives_fps}`);
    assert.ok(Math.abs(s.peak - +r.peak_ft) < 0.01, `peak ${s.peak} vs ${r.peak_ft}`);
  }
});

test('5 mph crosswind drift matches 3-wind-5mph.csv within 0.02 inch', () => {
  for (const r of csv('3-wind-5mph.csv').filter((r) => r.wind_5mph.startsWith('from left'))) {
    const s = shot({ dist: +r.target_ft, grams: +r.ball_g, fps: +r.muzzle_fps, wind: { right: 5 * MPH } });
    assert.ok(s);
    assert.ok(Math.abs(s.rightIn - +r.right_in) < 0.02, `${r.target_ft} ft: ${s.rightIn} vs ${r.right_in}`);
  }
});

test('out of reach past 15 degrees', () => {
  assert.equal(shot({ dist: 400, grams: 2.5, fps: 260 }), null);
});
