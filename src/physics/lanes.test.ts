import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MPH, dragK, fly, shot } from './ballistics.ts';
import { BOUNCE_FPS, arriveFps, bounceDistance, laneFlight, slowAt, spreadFor, windSpread } from './lanes.ts';

test('the spread table is what the script makes (rerun scripts/lane-spread.ts if the model changes)', () => {
  for (const d of [10, 75, 150, 250]) {
    const fresh = windSpread(d)!;
    const t = spreadFor(d);
    for (let i = 0; i < fresh.side.length; i++) {
      assert.ok(Math.abs(fresh.side[i] - t.side[i]) < 1e-9, `${d} ft side ${i}`);
      assert.ok(Math.abs(fresh.down[i] - t.down[i]) < 1e-9, `${d} ft down ${i}`);
    }
  }
});

test('side spread at the end is the 2 mph full crosswind drift (the widest any breeze can push it)', () => {
  const d = 150;
  const s = laneFlight(d)!;
  const cross = fly(290, dragK(), s.aimDeg, d, { height: 4, ground: false, wind: { right: 2 * MPH } })!;
  const side = s.spread.side[10];
  assert.ok(side <= Math.abs(cross.z) + 1e-6, `${side} vs ${cross.z}`);
  assert.ok(side > Math.abs(cross.z) * 0.97, `random breezes should get close to the max: ${side} vs ${cross.z}`);
});

test('arrival speed matches an aimed deck shot', () => {
  for (const d of [50, 100, 150, 200]) {
    const s = shot({ dist: d, height: 4, target: 3 })!;
    assert.ok(Math.abs(arriveFps(d) - s.v) < 0.1, `${d}: ${arriveFps(d)} vs ${s.v}`);
    assert.ok(Math.abs(laneFlight(d)!.fps - s.v) < 0.1, `${d} flight: ${laneFlight(d)!.fps} vs ${s.v}`);
  }
});

test('290 fps paint drops under 100 fps a bit before 150 ft', () => {
  const d = bounceDistance();
  assert.ok(d > 140 && d < 150, String(d));
  assert.equal(slowAt(laneFlight(120)!), null);
  const far = laneFlight(170)!;
  assert.ok(far.fps < BOUNCE_FPS);
  const at = slowAt(far)!;
  assert.ok(at > 0.8 && at < 0.9, String(at));
});

test('the arc starts at the gun and ends on the target height', () => {
  const s = laneFlight(130, 4, 3)!;
  assert.equal(s.path[0].y, 4);
  assert.ok(Math.abs(s.path[s.path.length - 1].y - 3) < 0.01);
  assert.ok(s.peak > 4 && s.peak < 8, String(s.peak));
  assert.equal(laneFlight(130, 4, 3), s, 'kept, not worked out again');
});

test('out of reach past the table', () => {
  assert.equal(laneFlight(400), null);
});

test('bouncier paint: the slow part starts sooner at 130 and 160 fps', () => {
  const f = laneFlight(140)!;
  assert.equal(slowAt(f, 100), null);
  const a130 = slowAt(f, 130)!, a160 = slowAt(f, 160)!;
  assert.ok(a160 < a130 && a130 < 1, `${a160} ${a130}`);
  assert.ok(bounceDistance(160) < bounceDistance(130) && bounceDistance(130) < bounceDistance(100));
});
