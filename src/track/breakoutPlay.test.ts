import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRAWL, PACE, STAND_FOR, asOneRun, ballsAt, looking, momentLengths, moveOf, onTheirOwn, poseAt, routeOf, spotAfter, stepAt, timeline, withMove, type Played, type Step } from './breakoutPlay.ts';
import { newRun, shootHere, spot, type Move, type Pt } from './runs.ts';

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

test('Shoot held for part of a run shows paint from that part only', () => {
  // A 40 ft run (2 s), shooting from a quarter of the way to halfway: 0.5 s to 1 s.
  const b = plan([{ beat: 1, x: 43.2, y: 46, tx: 140, ty: 46, shooting: true, burst: [0.25, 0.5] }]);
  assert.equal(ballsAt(b, 0, 1, 0.45).length, 0);
  assert.ok(ballsAt(b, 0, 1, 0.8).length > 0);
  assert.equal(ballsAt(b, 0, 1, 1.9).length, 0);
  assert.equal(ballsAt(b, 0, 1, 2.5).length, 0, 'and they stop once they are there');
  b.slots[0].steps[0].fire = true;
  assert.ok(ballsAt(b, 0, 1, 2.5).length > 0, 'unless Shoot was still held');
});

// ---- v3.87: drawn routes, several shots, delays, and nobody waiting ----
const L: Pt[] = [[3.2, 46], [3.2, 66], [43.2, 66]];
const shot = (a: number, b = a, still?: boolean) => ({ a, b, tx: 140, ty: 60, ...(still && { still }) });

test('Play runs the drawn route, not a straight line', () => {
  const b = withMove(plan(), 0, 1, { path: L, shots: [] });
  assert.deepEqual(poseAt(b, 0, 1, 1), [3.2, 66]);
  assert.deepEqual(spotAfter(b, 0, 1), [43.2, 66]);
  assert.equal(momentLengths(b)[0], 60 / PACE);
});

test('A delay: they stand and shoot, then run', () => {
  const b = withMove(plan(), 0, 1, newRun(shootHere({ path: [], shots: [] }, [3.2, 46]), L));
  assert.deepEqual(poseAt(b, 0, 1, STAND_FOR - 0.01), [3.2, 46]);
  assert.ok(ballsAt(b, 0, 1, 0.3).length > 0);
  assert.deepEqual(poseAt(b, 0, 1, STAND_FOR + 1), [3.2, 66]);
  assert.equal(ballsAt(b, 0, 1, STAND_FOR + 1.5).length, 0, 'and they don’t shoot on the way');
  assert.equal(momentLengths(b)[0], 60 / PACE + STAND_FOR);
});

test('Several shots on one run each show their own paint', () => {
  // 60 ft in 3 s: a point at 0.6 s, a stretch from 1.8 s to 2.1 s, and a stand at the end.
  const b = withMove(plan(), 0, 1, { path: L, shots: [shot(0.2), { ...shot(0.6, 0.7), ty: 10 }, shot(1, 1, true)] });
  const paint = (t: number) => ballsAt(b, 0, 1, t).length > 0;
  assert.deepEqual([0.5, 0.75, 1.7, 1.95, 2.9, 3.2].map(paint), [false, true, false, true, false, true]);
});

test('Saving a step keeps an aim that may be just looking, and never turns it into a shot', () => {
  const b = plan([{ beat: 1, x: 23.2, y: 46, tx: 100, ty: 46 }]);
  assert.deepEqual(moveOf(b, 0, 1).shots, []);
  const after = withMove(b, 0, 1, shootHere(moveOf(b, 0, 1), [23.2, 46]));
  const st = stepAt(after, 0, 1)!;
  assert.equal(st.shots?.length, 1);
  assert.ok(looking(st) && st.tx === 100 && !st.fire);
  assert.equal(stepAt(withMove(b, 0, 1, { path: [], shots: [] }, false), 0, 1), undefined);
});

test('An older shot changes into the new kind when its step is changed, once', () => {
  const b = plan([{ beat: 1, x: 43.2, y: 46, tx: 140, ty: 46, shooting: true, burst: [0.25, 0.5], fire: true }]);
  const m = moveOf(b, 0, 1);
  assert.deepEqual(m.shots.map((s) => [s.a, s.b, !!s.still]), [[0.25, 0.5, false], [1, 1, true]]);
  const st = stepAt(withMove(b, 0, 1, m), 0, 1)!;
  assert.deepEqual(Object.keys(st).sort(), ['beat', 'path', 'shots', 'x', 'y']);
});

test('A new end for step 1 is where step 2 starts, whether they run or stand there', () => {
  let b = withMove(plan(), 0, 1, { path: L, shots: [] });
  b = withMove(b, 0, 2, shootHere({ path: [], shots: [] }, [43.2, 66]));
  b = withMove(b, 0, 3, { path: [[43.2, 66], [60, 66], [60, 90]], shots: [shot(0.5)] });
  b = withMove(b, 0, 1, { path: [[3.2, 46], [30, 30]], shots: [] });
  assert.deepEqual(spotAfter(b, 0, 2), [30, 30], 'still standing there');
  const m = moveOf(b, 0, 3);
  assert.deepEqual(m.path[0], [30, 30]);
  assert.deepEqual(m.path.at(-1), [60, 90]);
  assert.equal(spot(m.path, 0)[0], 30);
  b = withMove(b, 0, 1, { path: [], shots: [] });
  assert.deepEqual(spotAfter(b, 0, 2), [3.2, 46], 'back at the start once step 1 is cleared');
});

test('Nobody waits for the others in a new breakout, and everyone still does in an older one', () => {
  const steps: Step[][] = [[{ beat: 1, x: 23.2, y: 46 }, { beat: 2, x: 43.2, y: 46 }], [{ beat: 1, x: 63.2, y: 53 }]];
  const old = plan(...steps);
  assert.ok(!onTheirOwn(old) && onTheirOwn(plan()));
  assert.deepEqual(timeline(old).at(0, 2), { beat: 1, sec: 2 }, 'waits for the 60 ft run');
  const own = timeline({ ...old, own: true });
  assert.deepEqual(own.at(0, 1.5), { beat: 2, sec: 0.5 });
  assert.deepEqual(own.at(1, 1.5), { beat: 1, sec: 1.5 });
  assert.ok(own.total > 3 && own.total < 4);
  assert.deepEqual(own.parts(0).map((s) => +s.toFixed(3)), [1, 1]);
});

test('Paint fired at the end of one step still lands during the next', () => {
  let b: Played = { ...plan(), own: true };
  b = withMove(b, 0, 1, shootHere({ path: [], shots: [] }, [3.2, 46]));
  b = withMove(b, 0, 2, { path: [[3.2, 46], [43.2, 46]], shots: [] });
  assert.ok(timeline(b).balls(0, STAND_FOR + 0.2).length > 0);
  assert.equal(timeline(b).balls(0, STAND_FOR + 1).length, 0);
});

test('Changing step 1 after step 2 is set keeps them joined, and step 2 still ends where it did', () => {
  let b = withMove(plan(), 0, 1, { path: L, shots: [] });
  b = withMove(b, 0, 2, { path: [[43.2, 66], [55, 80], [70, 60]], shots: [shot(0.5)] });
  b = withMove(b, 0, 1, { path: [[3.2, 46], [30, 20]], shots: [] });
  assert.deepEqual(stepAt(b, 0, 2)!.path!.slice(0, 2), [30, 20], 'saved that way too, for the small pictures');
  const m = moveOf(b, 0, 2);
  assert.deepEqual([m.path[0], m.path.at(-1)], [[30, 20], [70, 60]]);
  assert.equal(m.shots.length, 1);
  assert.deepEqual(poseAt(b, 0, 2, 0), spotAfter(b, 0, 1));
});

test('A route an older Dodgy left behind, by moving only the player, is ignored', () => {
  const s = { ...stepAt(withMove(plan(), 0, 1, { path: L, shots: [] }), 0, 1)!, x: 45, y: 80 };
  assert.equal(routeOf(s), undefined);
  assert.deepEqual(moveOf(plan([s]), 0, 1).path, [[3.2, 46], [45, 80]]);
});

test('An older standing shot also marked On the run is one shot, not two', () => {
  const b = plan([{ beat: 1, x: 3.2, y: 46, tx: 140, ty: 60, fire: true, shooting: true }]);
  assert.equal(moveOf(b, 0, 1).shots.length, 1);
});

test('A delay takes as long as it says, and 0.8 seconds when it says nothing', () => {
  const run = (secs?: number) => withMove(plan(), 0, 1, { path: [[3.2, 46], [3.2, 66]], shots: [{ a: 0, b: 0, tx: 100, ty: 46, still: true, ...(secs && { secs }) }] });
  const lasts = (b: Played) => momentLengths(b)[0] - 20 / PACE;
  assert.ok(Math.abs(lasts(run()) - 0.8) < 1e-9);
  assert.ok(Math.abs(lasts(run(2)) - 2) < 1e-9);
  assert.deepEqual(poseAt(run(2), 0, 1, 1.9), [3.2, 46]);
});

test('Marks are saved with a run, and a step without them is saved as it always was', () => {
  const path: Pt[] = [[3.2, 46], [3.2, 66]];
  const b = withMove(plan(), 0, 1, { path, shots: [], marks: [{ k: 'dive', at: 0.51239 }] });
  assert.deepEqual(stepAt(b, 0, 1)!.marks, [{ k: 'dive', at: 0.5124 }]);
  assert.deepEqual(moveOf(b, 0, 1).marks, [{ k: 'dive', at: 0.5124 }]);
  assert.ok(!('marks' in stepAt(withMove(plan(), 0, 1, { path, shots: [] }), 0, 1)!));
});

test('A crawl plays at a crawl, and a dive at a run until it lands', () => {
  const go = (marks: Move['marks'], shots: Move['shots'] = []) => withMove(plan(), 0, 1, { path: [[3.2, 46], [3.2, 86]], shots, marks });
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is ${b}`);
  const lasts = (b: Played) => momentLengths(b)[0];
  near(lasts(go(undefined)), 40 / PACE);
  near(lasts(go([{ k: 'slide', at: 1 }])), 40 / PACE);
  near(lasts(go([{ k: 'crawl', at: 0.5 }])), 20 / PACE + 20 / CRAWL);
  near(lasts(go([{ k: 'crawl', at: 0.25 }, { k: 'run', at: 0.5 }])), 30 / PACE + 10 / CRAWL);
  near(lasts(go([{ k: 'dive', at: 0.5 }])), 29 / PACE + 11 / CRAWL);
  near(lasts(go([{ k: 'dive', at: 0.9 }])), 40 / PACE); // it lands them there
  near(lasts(go([{ k: 'dive', at: 0.5 }, { k: 'run', at: 0.6 }])), 40 / PACE); // up again as they land
  near(poseAt(go([{ k: 'crawl', at: 0.5 }]), 0, 1, 2)[1], 46 + 20 + CRAWL);
  // A stop partway through the crawl.
  const b = go([{ k: 'crawl', at: 0.5 }], [{ a: 0.75, b: 0.75, tx: 100, ty: 46, still: true, secs: 2 }]);
  near(poseAt(b, 0, 1, 1 + 10 / CRAWL + 1.9)[1], 76);
  near(poseAt(b, 0, 1, 1 + 10 / CRAWL + 3)[1], 76 + CRAWL);
});
