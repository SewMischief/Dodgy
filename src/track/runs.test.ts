import { test } from 'node:test';
import assert from 'node:assert/strict';
import { along, dotsOf, dragDot, dragTail, endTail, firstTarget, gap, lengthOf, marks, marksIn, newRun, putDelay, putMark, redraw, runOn, shootHere, shotAt, shotFrom, slim, smooth, spot, spotAt, startFrom, tailOf, tidy, type Mark, type Move, type Pt } from './runs.ts';

const SCALE = 5;
const near = (a: Pt, b: Pt, r = 0.5) => assert.ok(gap(a, b) < r, `${a} is not near ${b}`);
const line = (from: Pt, to: Pt, n = 20): Pt[] => Array.from({ length: n + 1 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]);
const none: Move = { path: [], shots: [] };
const run = (...shots: Move['shots']): Move => ({ path: line([0, 50], [40, 50]), shots });
const shot = (a: number, b = a, still?: boolean) => ({ a, b, tx: 100, ty: 50, ...(still && { still }) });

test('a run keeps the drawn route, without the shakes, and its ends stay put', () => {
  const shaky = Array.from({ length: 61 }, (_, i): Pt => [i, 50 + 15 * Math.sin((i / 60) * Math.PI) + (i % 2 ? 0.6 : -0.6)]);
  shaky[0] = [0, 50];
  shaky[60] = [60, 50];
  const s = smooth(shaky, SCALE);
  near(s[0], [0, 50], 0.01);
  near(s.at(-1)!, [60, 50], 0.01);
  assert.ok(spot(s, 0.5)[1] > 62, 'the bend is still there');
  assert.ok(lengthOf(s) < lengthOf(shaky) * 0.8);
  const kept = slim(s);
  assert.ok(kept.length < 30);
  for (const p of s) assert.ok(gap(spot(kept, along(p, kept)), p) < 0.15);
});

test('tap Shoot, then drag: the shot stays where they stood', () => {
  const m = newRun(shootHere(none, [3, 50]), line([3, 50], [40, 80]));
  assert.equal(m.shots.length, 1);
  assert.ok(m.shots[0].still && m.shots[0].a === 0);
  near(shotFrom(m, m.shots[0], [3, 50]), [3, 50]);
});

test('Shoot during a drag: a quick press is one point, a held one is a stretch, and each starts where it was fired', () => {
  const pts = line([0, 50], [40, 50]);
  const took = marks(pts, [{ at: 2, end: 3, down: 0, up: 100 }, { at: 10, end: 15, down: 500, up: 1500 }, { at: 18, down: 2000 }], 3000);
  assert.deepEqual(took.map((f) => +f.toFixed(2)), [0.1, 0.1, 0.5, 0.75, 0.9, 1]);
  const m = newRun(none, pts, took);
  near(shotFrom(m, m.shots[1], [0, 50]), [25, 50]);
  for (const s of m.shots) for (const o of m.shots) assert.ok(s === o || Math.hypot(s.tx - o.tx, s.ty - o.ty) >= 9, 'their targets don’t sit on each other');
});

test('drawing a run again keeps a standing shot, and shots on the new run take over the old targets', () => {
  const m = newRun({ ...run(shot(0, 0, true), { ...shot(0.2, 0.4), tx: 90, ty: 20 }) }, line([0, 50], [0, 90]), [0.5, 0.6]);
  assert.deepEqual(m.shots.map((s) => [s.a, s.tx, s.ty]), [[0, 100, 50], [0.5, 90, 20]]);
});

test('running on keeps every shot on the same spot', () => {
  const m = runOn(run(shot(0.5), shot(1, 1, true)), line([40, 50], [40, 90]), [0, 0.5]);
  near(m.path.at(-1)!, [40, 90]);
  near(spot(m.path, m.shots[0].a), [20, 50]);
  near(spot(m.path, m.shots[1].a), [40, 50]);
  near(spot(m.path, m.shots[2].b), [40, 70]);
});

test('redrawing a part changes only that part, and shots keep their spots', () => {
  const bump: Pt[] = [[10, 50], [13, 60], [20, 66], [27, 60], [30, 50]];
  const m = redraw(run(shot(0.1), shot(0.9)), 0.25, bump, SCALE);
  near(m.path[0], [0, 50]);
  near(m.path.at(-1)!, [40, 50]);
  assert.ok(Math.max(...m.path.map((p) => p[1])) > 60);
  near(spot(m.path, m.shots[0].a), [4, 50]);
  near(spot(m.path, m.shots[1].a), [36, 50]);
  const back = redraw(run(), 0.75, [...bump].reverse(), SCALE);
  near(back.path[0], [0, 50]);
  near(back.path.at(-1)!, [40, 50]);
});

test('redrawing off the line gives the run a new end', () => {
  const m = redraw(run(shot(0.1)), 0.5, line([20, 50], [20, 90]), SCALE);
  near(m.path.at(-1)!, [20, 90]);
  near(spot(m.path, m.shots[0].a), [4, 50]);
});

const drag = (m: Move, pts: Pt[]) => {
  const t = tailOf(m);
  for (const p of pts) dragTail(t, p, SCALE);
  return endTail(m, t, [], SCALE);
};

test('dragging the player: a little moves the end, back along the line shortens, anything else runs on', () => {
  const nudge = drag(run(shot(0.5)), line([40, 50], [42, 53], 5));
  assert.equal(nudge.did, 'end');
  near(nudge.move.path.at(-1)!, [42, 53]);
  near(spot(nudge.move.path, nudge.move.shots[0].a), [20, 50]);
  const back = drag(run(shot(0.25)), line([40, 50], [20, 50]));
  assert.equal(back.did, 'short');
  near(back.move.path.at(-1)!, [20, 50], 1);
  near(spot(back.move.path, back.move.shots[0].a), [10, 50]);
  const on = drag(run(), line([40, 50], [70, 80]));
  assert.equal(on.did, 'on');
  near(on.move.path.at(-1)!, [70, 80]);
  assert.equal(drag(run(shot(1, 1, true)), line([40, 50], [42, 51], 5)).did, 'on', 'a standing shot at the end stays put');
});

test('dots move the target, the point, and each end of a stretch', () => {
  const m = run(shot(0.5), shot(0.2, 0.8));
  assert.deepEqual(dotsOf(m, [], SCALE).map((d) => d.k), ['to', 'ab', 'to', 'a', 'b']);
  assert.equal(dragDot(m, { n: 0, k: 'to' }, [90, 9]).shots[0].tx, 90);
  assert.equal(dragDot(m, { n: 0, k: 'ab' }, [10, 55]).shots[0].b, 0.25);
  assert.equal(dragDot(m, { n: 1, k: 'a' }, [39, 50]).shots[1].a.toFixed(2), '0.77', 'the ends never cross');
  assert.equal(m.shots[0].a, 0.5, 'the move itself is never changed');
});

test('a tap finds the shot it is on, and only its line when asked', () => {
  const m = run({ ...shot(0.5), tx: 100, ty: 100 });
  const dots = dotsOf(m, [], SCALE);
  assert.equal(shotAt(m, [0, 50], [99, 99], dots, SCALE, 0)?.n, 0);
  assert.equal(shotAt(m, [0, 50], [60, 75], dots, SCALE, 12)?.n, 0);
  assert.equal(shotAt(m, [0, 50], [60, 75], dots, SCALE, 0), undefined);
  assert.equal(shotAt(m, [0, 50], [60, 20], dots, SCALE, 12), undefined);
  assert.equal(shotAt(m, [0, 50], [60, 76], dots, SCALE, 4), undefined, 'something else is closer');
});

test('a first target is across the field, off the others, and never beside the shooter', () => {
  assert.deepEqual(firstTarget([36, 103], []), [114, 103]);
  assert.deepEqual(firstTarget([36, 103], [[114, 103]]), [114, 112]);
  assert.equal(firstTarget([70, 60], [])[0], 110);
});

test('a run follows its new start, and its end stays', () => {
  const p = startFrom(line([0, 50], [40, 50]), [0, 60]);
  near(p[0], [0, 60]);
  near(p.at(-1)!, [40, 50]);
  near(spot(p, 0.5), [20, 55]);
});

test('A delay on a run keeps its dot off the start, where the run is redone', () => {
  const m = { path: [[3, 46], [40, 28]] as Pt[], shots: [{ a: 0, b: 0, tx: 140, ty: 46, still: true }] };
  const dot = dotsOf(m, [[40, 28]], 6).find((d) => d.k === 'ab')!;
  assert.ok(gap(dot.at, m.path[0]) * 6 > 22);
});

test('marks keep only what changes something, and a slide ends the run on their feet', () => {
  const T = (...m: Mark[]) => tidy(m).marks;
  assert.equal(T(), undefined);
  assert.equal(T({ k: 'run', at: 0.5 }), undefined, 'already running');
  assert.deepEqual(T({ k: 'crawl', at: 0.6 }, { k: 'dive', at: 0.4 }), [{ k: 'dive', at: 0.4 }], 'a dive lands in a crawl');
  assert.deepEqual(T({ k: 'dive', at: 0.2 }, { k: 'run', at: 0.5 }, { k: 'slide', at: 0.3 }), [{ k: 'dive', at: 0.2 }, { k: 'run', at: 0.5 }, { k: 'slide', at: 1 }]);
  assert.deepEqual(T({ k: 'slide', at: 1 }, { k: 'crawl', at: 0.9 }), [{ k: 'crawl', at: 0.9 }], 'nobody slides in from a crawl');
});

test('marks stay on the same spot when the run grows, is shortened, or is redrawn, and go with a whole new run', () => {
  const line: Pt[] = [[10, 60], [30, 60]];
  const m: Move = { path: line, shots: [], marks: [{ k: 'dive', at: 0.5 }, { k: 'run', at: 0.75 }, { k: 'slide', at: 1 }] };
  const on = runOn(m, [[30, 60], [50, 60]]);
  assert.deepEqual(on.marks, [{ k: 'dive', at: 0.25 }, { k: 'run', at: 0.375 }, { k: 'slide', at: 1 }]);
  const t = tailOf(m);
  for (let x = 30; x >= 22; x -= 0.5) dragTail(t, [x, 60], 5);
  const short = endTail(m, t, [], 5);
  assert.equal(short.did, 'short');
  assert.deepEqual(short.move.marks!.map((q) => q.k), ['dive'], 'past the new end, the rest are gone');
  assert.ok(Math.abs(spot(short.move.path, short.move.marks![0].at)[0] - 20) < 0.1);
  const bent = redraw({ ...m, marks: [{ k: 'crawl', at: 0.9 }] }, 0.2, [[14, 60], [17, 66], [20, 66], [24, 60]], 5);
  assert.ok(gap(spot(bent.path, bent.marks![0].at), [28, 60]) < 0.3);
  assert.equal(newRun(m, line).marks, undefined);
});

test('part of a run has its own marks, and starts down if they already were', () => {
  const all: Mark[] = [{ k: 'dive', at: 0.25 }, { k: 'run', at: 0.75 }, { k: 'slide', at: 1 }];
  assert.deepEqual(marksIn(all, 0, 0.5), { marks: [{ k: 'dive', at: 0.5 }] });
  assert.deepEqual(marksIn(all, 0.5, 1), { marks: [{ k: 'crawl', at: 0 }, { k: 'run', at: 0.5 }, { k: 'slide', at: 1 }] });
  assert.deepEqual(marksIn(all, 0.25, 0.5), { marks: [{ k: 'dive', at: 0 }] }, 'one right at the start is still a dive');
  assert.deepEqual(marksIn(undefined, 0, 1), {});
});

test('a button puts a mark on the tapped spot, another one changes it, and the same one takes it off', () => {
  const m: Move = { path: [[10, 60], [50, 60]], shots: [] };
  const dive = putMark(m, 0.5, 'dive');
  assert.deepEqual(dive.marks, [{ k: 'dive', at: 0.5 }]);
  assert.deepEqual(putMark(dive, 0.5, 'crawl').marks, [{ k: 'crawl', at: 0.5 }]);
  assert.ok(!('marks' in putMark(dive, 0.5, 'dive')));
  assert.deepEqual(putMark(dive, 0.5, 'run'), m, 'running there is as it was');
  assert.deepEqual(putMark(dive, 0.9, 'slide').marks, dive.marks, 'nobody slides in from a crawl');
  const slide = putMark(putMark(dive, 0.7, 'run'), 0.9, 'slide');
  assert.deepEqual(slide.marks!.at(-1), { k: 'slide', at: 1 });
  assert.equal(putMark(slide, 0.2, 'slide').marks!.length, 2, 'and off again from anywhere');
});

test('Delay goes through its seconds, then off, and changes one drawn with Shoot too', () => {
  let m: Move = { path: [[10, 60], [50, 60]], shots: [] };
  const all = Array.from({ length: 5 }, () => (m = putDelay(m, 0.25)).shots[0]?.secs);
  assert.deepEqual(all, [1.5, 2, 3, 1, undefined]);
  assert.equal(m.shots.length, 0);
  const shot = { ...shootHere({ path: [], shots: [] }, [10, 60]), path: m.path };
  const now = putDelay(shot, 0);
  assert.equal(now.shots.length, 1);
  assert.deepEqual([now.shots[0].secs, now.shots[0].tx], [1.5, shot.shots[0].tx]);
});

test('a tap on the line picks the spot, or the mark, delay, or start beside it', () => {
  const m: Move = { path: [[10, 60], [50, 60]], shots: [{ a: 0.75, b: 0.75, tx: 100, ty: 60, still: true }], marks: [{ k: 'dive', at: 0.5 }] };
  assert.equal(spotAt(m, [20, 61], 5)!.f, 0.25);
  assert.equal(spotAt(m, [12, 60], 5)!.f, 0);
  assert.equal(spotAt(m, [31.5, 60], 5)!.f, 0.5);
  assert.equal(spotAt(m, [39, 60], 5)!.f, 0.75);
  assert.equal(spotAt(m, [20, 64], 5), undefined);
});
