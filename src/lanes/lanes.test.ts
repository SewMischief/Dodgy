import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import { shotMark, startHere, startOn } from './lanes.ts';
import { laneFlight } from '../physics/lanes.ts';
import { dragK, fly } from '../physics/ballistics.ts';
import { markHeights } from '../lib/marks.ts';
import type { Opp } from '../lib/sight';
import type { Mark } from '../lib/types';

const { cleanMarks } = await import('../lib/importCheck.ts');
const { NEEDS, NEEDS_LOB, needsOf, tooNew } = await import('../plans/format.ts');

const opp = (x: number, y: number, pose: Opp['pose'] = 'standing'): Opp => ({ id: 'o', x, y, dir: 180, width: 90, pose, on: true, color: '#fff' });
const lane: Mark = { id: 'a', layer: 'lane', points: [20, 60, 100, 60] };

test('a saved shot is an ordinary lane with its own heights, whatever Shot Dynamics says', () => {
  const m = shotMark({ from: [48.253, 106.65, 5.187], to: [122.08, 106.005, 3.733], up: 0 }, 'n')!;
  assert.deepEqual(m, { id: 'n', layer: 'lane', points: [48.3, 106.7, 122.1, 106], heights: [5.19, 3.73], hand: [0, 1] });
  assert.deepEqual(markHeights(m, 4), [5.19, 3.73]);
  assert.equal(shotMark({ from: [10, 10, 5], to: [11, 10, 5], up: 0 }, 'n'), null);
});

test('the lane drawn for a saved shot is the shot: same aim, flat and lobbed', () => {
  for (const deg of [1.2, 74]) {
    const end = fly(290, dragK(), deg, 90, { height: 5 })!;
    const lob = !!shotMark({ from: [10, 60, 5], to: [100, 60, end.y], up: deg }, 'n')!.lob;
    assert.equal(lob, deg > 30);
    const f = laneFlight(90, 5, end.y, undefined, lob)!;
    assert.ok(Math.abs(f.aimDeg - deg) < 0.05, `${deg}: ${f.aimDeg}`);
    assert.ok(Math.abs(f.time - end.t) < 0.01);
  }
});

test('a lob goes higher to the same spot, and is out of reach past the longest shot', () => {
  const flat = laneFlight(120, 4, 3)!, lob = laneFlight(120, 4, 3, undefined, true)!;
  assert.ok(lob.peak > flat.peak * 5 && lob.time > flat.time * 2);
  assert.ok(Math.abs(lob.path.at(-1)!.y - 3) < 0.05);
  assert.equal(laneFlight(900, 4, 3, undefined, true), null);
});

test('a lob is kept in a file, on lanes only, and an older Dodgy is told to update', () => {
  assert.equal(cleanMarks([{ ...lane, lob: true }])[0].lob, true);
  assert.equal('lob' in cleanMarks([{ ...lane, lob: 'yes' }])[0], false);
  assert.equal('lob' in cleanMarks([{ ...lane, layer: 'breakout', lob: true }])[0], false);
  assert.equal(needsOf({ marks: [{ ...lane, lob: true }] }), NEEDS_LOB);
  assert.equal(needsOf({ marks: [lane] }), NEEDS);
});

test('shooting a lane starts at its shooter, looking down it, with somebody at the end', () => {
  const s = startOn(lane, [], false)!;
  assert.deepEqual([s.x, s.y, s.look, s.save], [20, 60, 0, false]);
  assert.deepEqual(s.opps, [{ x: 100, y: 60, low: false }]);
  // An opp already there stands in for them, and the others stay where the plan has them.
  const two = startOn(lane, [opp(98, 61, 'prone'), opp(70, 20)], true)!;
  assert.deepEqual(two.opps, [{ x: 98, y: 61, low: true }, { x: 70, y: 20, low: false }]);
});

test('a runner shoots from the end of their breakout, facing the other team', () => {
  assert.deepEqual(startOn({ id: 'b', layer: 'breakout', points: [0, 60, 20, 80, 50, 100], name: 'Snake' }, [], true), { x: 50, y: 100, look: 0, name: 'Snake', opps: [], save: true });
  assert.equal(startOn({ id: 'b', layer: 'breakout', points: [150, 60, 100, 100] }, [], true)!.look, 180);
  assert.equal(startOn({ id: 'b', layer: 'bounce', points: [0, 0, 1, 1, 2, 2] }, [], true), null);
});

test('from where you stand, you look the way the 3D view does', () => {
  // The view at yaw 0 looks toward -z, which is up the field's y.
  assert.equal(Math.round(startHere(10, 20, 0, [], true).look), -90);
  assert.ok(Math.abs(startHere(10, 20, -Math.PI / 2, [], true).look) < 1e-9);
});

test('this Dodgy can open its own plans with a lob', () => {
  // Otherwise the newest version would refuse its own team's plans, and no update would fix it.
  assert.equal(tooNew(NEEDS_LOB), false);
});
