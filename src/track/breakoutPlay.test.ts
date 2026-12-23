import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACE, asOneRun, ballsAt, momentLengths, poseAt, spotAfter, type Played, type Step } from './breakoutPlay.ts';

const plan = (...steps: Step[][]): Played => ({ id: 'b', layoutId: 'l', name: 'B', updatedAt: 0, slots: Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: steps[i] ?? [] })) });

test('A player runs from the last spot to the next, then waits there', () => {
  const b = plan([{ beat: 1, x: 23.2, y: 46 }, { beat: 3, x: 43.2, y: 46 }]);
  assert.deepEqual(spotAfter(b, 0, 0), [3.2, 46]);
  assert.deepEqual(poseAt(b, 0, 1, 10 / PACE), [13.2, 46]);
  assert.deepEqual(poseAt(b, 0, 1, 99), [23.2, 46]);
  assert.deepEqual(poseAt(b, 0, 2, 5), [23.2, 46], 'nothing happens for them in moment 2');
  assert.deepEqual(poseAt(b, 0, 3, 99), [43.2, 46]);
});

test('Each moment lasts as long as its longest run, and an empty one still shows', () => {
  const b = plan([{ beat: 1, x: 23.2, y: 46 }, { beat: 3, x: 63.2, y: 46 }], [{ beat: 1, x: 13.2, y: 53 }]);
  const [one, two, three] = momentLengths(b);
  assert.equal(one, 20 / PACE);
  assert.ok(two > 0);
  assert.equal(three, 40 / PACE);
  assert.equal(momentLengths(plan()).length, 1);
});

test('Only a drawn shot shows paint: an older or scouted aim line may be just looking', () => {
  const aim = { beat: 1, x: 3.2, y: 46, tx: 100, ty: 46 };
  assert.equal(ballsAt(plan([aim]), 0, 1, 0.2).length, 0);
  assert.equal(ballsAt(plan([{ ...aim, shooting: true }]), 0, 1, 0.2).length, 0);
  assert.ok(ballsAt(plan([{ ...aim, fire: true }]), 0, 1, 0.2).length > 0);
});

test('A shot waits until they get there, unless it is on the run, and never passes its target', () => {
  const shot = { beat: 1, x: 23.2, y: 46, tx: 100, ty: 46, fire: true };
  assert.equal(ballsAt(plan([shot]), 0, 1, 0.3).length, 0);
  assert.ok(ballsAt(plan([{ ...shot, shooting: true }]), 0, 1, 0.3).length > 0);
  for (const q of ballsAt(plan([shot]), 0, 1, 2.1)) assert.ok(q[2] <= 100 && q[0] >= 23);
});

test('The breakout drawn in Plan plays as one run along its whole route', () => {
  const b = asOneRun(plan([{ beat: 1, x: 5, y: 50 }, { beat: 2, x: 25, y: 50 }, { beat: 3, x: 25, y: 70 }]));
  assert.equal(momentLengths(b).length, 1);
  assert.equal(momentLengths(b)[0], 40 / PACE);
  assert.deepEqual(poseAt(b, 0, 1, 0), [5, 50]);
  assert.deepEqual(poseAt(b, 0, 1, 30 / PACE), [25, 60]);
});
