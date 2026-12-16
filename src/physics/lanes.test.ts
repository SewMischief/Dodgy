import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MPH, dragK, fly, shot } from './ballistics.ts';
import { BOUNCE_FPS, PAINTS, STD_PAINT, arriveFps, bounceDistance, laneFlight, maxLane, paintFps, paintK, slowAt, spreadFor, windSpread } from './lanes.ts';

test('the spread table is what the script makes (rerun scripts/lane-spread.ts if the model changes)', () => {
  for (const [d, paint] of [[10, 2], [75, 2], [150, 2], [250, 2], [120, 0], [200, 4]]) {
    const fresh = windSpread(d, { paint })!;
    const t = spreadFor(d, paint);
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
  assert.ok(side <= Math.abs(cross.z) + 0.005, `${side} vs ${cross.z}`);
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

test('paint from the green line to the red line: better paint arrives faster, goes farther, and drifts less', () => {
  assert.equal(PAINTS.length, 5);
  assert.deepEqual([PAINTS[0].grams, PAINTS[0].caliber, PAINTS[0].fps], [3.5, 0.69, 300], 'green line = deck best ball');
  assert.ok(PAINTS.every((p) => p.grams <= 3.5), 'no paint over the ASTM F1979 3.5 g limit');
  assert.deepEqual([PAINTS[4].grams, PAINTS[4].caliber, PAINTS[4].fps], [2.5, 0.68, 270], 'red line = deck worst ball');
  assert.equal(paintFps(STD_PAINT), 290);
  for (let p = 1; p < PAINTS.length; p++) {
    assert.ok(arriveFps(150, p) < arriveFps(150, p - 1), `speed at 150 ft, paint ${p}`);
    assert.ok(bounceDistance(100, p) < bounceDistance(100, p - 1), `bounce distance, paint ${p}`);
    assert.ok(spreadFor(150, p).side[10] > spreadFor(150, p - 1).side[10], `breeze drift, paint ${p}`);
    assert.ok(laneFlight(150, 4, 3, p)!.time > laneFlight(150, 4, 3, p - 1)!.time, `time in the air, paint ${p}`);
  }
  // Each paint's arrival speed matches its own aimed deck shot.
  for (const p of [0, 4]) {
    const P = PAINTS[p];
    const s = shot({ dist: 120, height: 4, target: 3, fps: P.fps, grams: P.grams, caliber: P.caliber })!;
    assert.ok(Math.abs(arriveFps(120, p) - s.v) < 0.1, `paint ${p}: ${arriveFps(120, p)} vs ${s.v}`);
    assert.ok(Math.abs(paintK(p) - s.k) < 1e-12);
  }
});

test('the standard paint is what lanes always used (290 fps, 3 g .685)', () => {
  assert.equal(laneFlight(130, 4, 3), laneFlight(130, 4, 3, STD_PAINT));
  assert.ok(Math.abs(paintK() - dragK()) < 1e-15);
  assert.equal(maxLane(), 250);
});

test('the worst paint runs out of reach sooner, even aimed 30° up', () => {
  assert.ok(maxLane(4) < 250, String(maxLane(4)));
  assert.equal(laneFlight(maxLane(4) + 5, 4, 3, 4), null);
  assert.ok(laneFlight(maxLane(4), 4, 3, 4));
});

test('a taller shooter shoots from higher: the arc starts at the gun', () => {
  const low = laneFlight(100, 3, 3)!, high = laneFlight(100, 5, 3)!;
  assert.equal(high.path[0].y, 5);
  assert.ok(high.aimDeg < low.aimDeg, `${high.aimDeg} < ${low.aimDeg}`);
});
