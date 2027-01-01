import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimFor, length, numbersOf, partAt, readShot, sayShot, type Body, type End, type Flown, type PathPoint } from './read.ts';
import { dragK, fly } from '../physics/ballistics.ts';

const opp = (x: number, y = 60): Body => ({ x, y, top: 6, low: false });
/** A real flight down the field from x = 10, the barrel 2 in under the eye. */
function shot(up: number, stop: number): Flown {
  const path: PathPoint[] = [[10, 60, 5.2, 290, 0]];
  fly(290, dragK(), (up * 180) / Math.PI, 400, { height: 5.2, onStep: (p) => void (p.x <= stop && p.y > 0 && path.push([10 + p.x, 60, p.y, p.v, p.t])) });
  return { path, eye: [10, 60, 5.2 + 1 / 6], pitch: up, up, ux: 1, uy: 0 };
}

test('a hit gives the real drop, time, and speed at that distance', () => {
  const r = readShot(shot(0, 80), 'hit', opp(90.95));
  assert.equal(r.word, 'Hit');
  assert.deepEqual(numbersOf(r), [['80 ft', 'Distance'], ['22 in', 'Drop'], ['0.37 s', 'Flight'], ['163 fps', 'At the hit']]);
  assert.ok(Math.abs(r.under - r.drop - 2) < 0.01);
  assert.equal(partAt(r.at[2], r.who!), 'the belt');
  // 24 in under the crosshair, so the chest (4.2 ft) needs 6.2 ft: 3 in over a 6 ft player's head.
  assert.equal(sayShot(r), 'Hit the belt. For the chest, put the crosshair on 3 in over their head.');
});

test('a shot past somebody is read where it went by them, not where it landed', () => {
  const go = (up: number, y = 60) => readShot(shot(up, 400), 'ground', opp(70, y));
  assert.equal(go(0.1).word, 'High');
  assert.equal(go(0, 63).word, 'Left');
  assert.equal(go(0, 57).word, 'Right');
  assert.ok(Math.abs(go(0.1).dist - 60) < 0.01);
  assert.ok(Math.abs(go(0.1).drop - 11.3) < 0.1);
  assert.match(sayShot(go(0.1)), /^High\. For the chest, put the crosshair on /);
});

test('a shot that never got there has no aim to give', () => {
  for (const [end, word, say] of [['bunker', 'Bunker', 'It hit a bunker'], ['ground', 'Short', 'Short, it hit the turf']] as Array<[End, string, string]>) {
    const r = readShot(shot(-0.05, 30), end, opp(120));
    assert.equal(r.word, word);
    assert.equal(r.reached, false);
    assert.equal(aimFor(r), '');
    assert.ok(sayShot(r).startsWith(say + '. Paint dropped '), sayShot(r));
  }
  assert.equal(readShot(shot(0, 400), 'ground').word, 'Turf');
  assert.equal(readShot(shot(0.3, 140), 'out').word, 'Out');
});

test('a hit on the chest says where the crosshair was', () => {
  const r = readShot(shot(0, 60), 'hit', opp(70.95));
  assert.equal(sayShot(r), `Hit the chest. The crosshair was on ${partAt(r.cross, r.who!)}.`);
});

test('body parts, standing and crouched', () => {
  assert.equal(partAt(6.5, { top: 6, low: false }), '6 in over their head');
  assert.equal(partAt(4.2, { top: 6, low: false }), 'the chest');
  assert.equal(partAt(1.95, { top: 3.9, low: true }), 'the chest');
  assert.equal(partAt(0.5, { top: 6, low: false }), 'the feet');
});

test('a lob never says to aim a mile over their head', () => {
  const who = opp(60);
  const path: PathPoint[] = [[10, 60, 4.9, 290, 0], [40, 60, 160, 90, 3], [59, 60, 2, 80, 9], [61, 60, 0.6, 80, 9.1]];
  const r = readShot({ path, ux: 1, uy: 0, up: 1.4, eye: [10, 60, 5.1], pitch: 1.4 }, 'ground', who);
  assert.equal(aimFor(r), '');
  assert.equal(sayShot(r), 'Low. The lob passed at the legs.');
  assert.match(numbersOf(r)[1][0], /^\d+ ft$/);
  assert.equal(sayShot(readShot({ path, ux: 1, uy: 0, up: 1.4, eye: [10, 60, 5.1], pitch: 1.4 }, 'hit', who)).includes('crosshair'), false);
  assert.equal(length(119), '119 in');
  assert.equal(partAt(10, { top: 6, low: false }), '4 ft over their head');
});
