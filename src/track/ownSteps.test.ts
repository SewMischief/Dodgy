import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point, TrackEvent } from './types';
import type { Own, Who } from './ownSteps';
import type { Move, Pt } from './runs';

const o = await import('./ownSteps.ts');
const { computeStats, lifeOf, lifeOver, lifeText } = await import('./stats.ts');
const { bunkerCard } = await import('./bunkerStats.ts');
const { combine } = await import('./merge.ts');
const { made, checkMade } = await import('../lib/version.ts');
const { breakoutFromPoint, stateAt, switchEnds } = await import('./logic.ts');
const { lastChange } = await import('./undoLabel.ts');
const { cleanMatch } = await import('../lib/importCheck.ts');

let n = 0;
const id = () => 'n' + n++;
const a1: Who = { team: 'A', player: 'a1' };
const a2: Who = { team: 'A', player: 'a2' };
const b1: Who = { team: 'B', player: 'b1' };
const point = (more: Partial<Point> = {}): Own => ({ id: 'p', sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], events: [], beats: [1, 0, 0], started: true, steps: {}, clock: { '0:1': 1000 }, ...more }) as Own;
const run = (...pts: Pt[]): Move => ({ path: pts, shots: [] });
/** Runs there from wherever they are, and Set at `t`. */
const go = (p: Own, w: Who, to: Pt, t?: number): Own => {
  const slot = o.onField(p).findIndex((x) => x.team === w.team && x.player === w.player);
  const b = o.playedOf(p);
  const at = b.slots[slot].steps.at(-1);
  return o.setStep(o.putMove(p, w, o.stepNow(p, w), run(at ? [at.x, at.y] : b.starts![slot], to), id), w, t);
};
const out = (p: Own, w: Who, t: number | undefined, by?: Who): Own => {
  const s = stateAt(p, 2, 9999).get(`${w.team}:${w.player}`)!;
  return { ...p, events: [...p.events, { id: id(), ...o.nowIn(p, w, t), kind: 'out', ...w, x: s.x, y: s.y, by }] };
};
const ends = (p: Own, w: Who) => p.events.filter((e) => e.kind === 'move' && e.player === w.player).sort((x, y) => x.beat - y.beat).map((e) => [e.beat, e.x, e.y]);

test('everyone’s first Set is the breakout, with no time; later ones save when they were tapped', () => {
  let p = go(point(), a1, [30, 20], 4000);
  p = go(p, a1, [50, 20], 12000);
  assert.deepEqual(p.steps['A:a1'], [null, 12000]);
  assert.deepEqual(p.events.map((e) => [e.beat, e.phase]), [[1, 0], [2, 1]]);
  assert.equal(o.stepNow(p, a1), 3);
  assert.equal(o.stepNow(p, a2), 1, 'only that player moves on');
});

test('two taps close together, from video, or from two scouts have no known order', () => {
  assert.equal(o.orderOf({ t: 10000 }, { t: 13000 }), undefined);
  assert.ok(o.orderOf({ t: 10000 }, { t: 15000 })! < 0);
  assert.equal(o.orderOf({ t: null }, { t: 15000 }), undefined);
  assert.equal(o.orderOf({ t: 1000, from: 'x' }, { t: 90000, from: 'y' }), undefined);
});

test('a clock moved back gives no times until it catches up, and video never does', () => {
  let p = go(go(point(), a1, [30, 20]), a1, [50, 20], 20000);
  p = go(go(p, a2, [30, 90]), a2, [50, 90], 8000);
  assert.deepEqual(p.steps['A:a2'], [null, null]);
  p = go(p, a2, [60, 90], 25000);
  assert.deepEqual(p.steps['A:a2'], [null, null, 25000]);
  const clock = { acc: 500, at: 0 };
  assert.equal(o.sinceStart(point(), clock, 3500), 3000);
  assert.equal(o.sinceStart(point({ film: true }), clock, 3500), undefined);
  assert.equal(o.sinceStart(point({ clock: undefined }), clock, 3500), undefined);
  const film = o.asFilm({ ...out(p, b1, 30000), watch: [{ from: 0 }, { ...a1, from: 9000 }] });
  assert.ok(Object.values(film.steps).flat().every((t) => t === null) && film.events.every((e) => e.t === undefined));
  assert.deepEqual(film.watch, [{ from: 0 }], 'watched from partway says nothing without times');
});

test('changing a set step keeps later steps joined to it, and an out stays with its player', () => {
  let p = go(go(point(), a1, [30, 20]), a1, [50, 20], 12000);
  p = o.putMove(p, a1, 1, run([3.2, 46], [35, 30]), id);
  assert.deepEqual(ends(p, a1), [[1, 35, 30], [2, 50, 20]]);
  assert.deepEqual(p.events.find((e) => e.beat === 2)!.path!.slice(0, 2), [35, 30]);
  assert.deepEqual(p.steps['A:a1'], [null, 12000], 'its time stays');
  p = out(p, a1, 20000);
  p = o.putMove(p, a1, 2, run([35, 30], [60, 25]), id);
  const e = p.events.find((q) => q.kind === 'out')!;
  assert.deepEqual([e.x, e.y, e.beat], [60, 25, 3]);
  assert.equal(p.events.at(-1), e, 'nothing they drew comes after they went out');
});

test('taking back a run, or one shot, leaves the rest of the step joined', () => {
  let p = go(go(point(), a1, [30, 20]), a1, [50, 20], 12000);
  p = o.putMove(p, a1, 2, { path: [[30, 20], [50, 20]], shots: [{ a: 0.5, b: 0.5, tx: 0, ty: 0, way: 'S' }, { a: 1, b: 1, tx: 0, ty: 0, still: true, way: 'R' }] }, id);
  const [first] = p.events.filter((e) => e.kind === 'aim');
  const less = o.dropEvent(p, first.id, id);
  assert.deepEqual(less.events.filter((e) => e.kind === 'aim').map((e) => e.shot?.way), ['R']);
  const none = o.dropEvent(p, p.events.find((e) => e.kind === 'move' && e.beat === 1)!.id, id);
  assert.deepEqual(none.events.find((e) => e.kind === 'move')!.path!.slice(0, 2), [3.2, 56.5], 'their next run starts where they really were');
});

test('a shot is saved as straight, left, or right, never with a target', () => {
  const shot = { a: 0, b: 0, still: true as const };
  const p = o.putMove(point(), a1, 1, { path: [], shots: [{ ...shot, tx: 90, ty: 40, way: 'L' }] }, id);
  assert.deepEqual([p.events[0].tx, p.events[0].ty, p.events[0].shot?.way], [undefined, undefined, 'L']);
  const kept = o.playedOf(p).slots[0].steps[0].shots![0];
  assert.deepEqual([kept.way, kept.tx, kept.ty], ['L', p.events[0].x, p.events[0].y], 'and nothing makes one up');
  const { heat } = computeStats([{ match: game([{ ...p, done: true, winner: 'A' }]) }], {});
  assert.deepEqual([heat.looking.length, heat.shotAt.length, heat.shootingFrom.length], [0, 0, 1]);
  assert.ok(o.marked({ path: [], shots: [kept] }, [3, 46], 1, 10).shots[0].ty < 46);
});

test('a swipe on Shoot follows the screen, and is saved as the player’s own left or right', () => {
  assert.deepEqual([o.swiped(1, 0, -30), o.swiped(1, 0, 30), o.swiped(-1, 0, -30), o.swiped(-1, 0, 30)], ['L', 'R', 'R', 'L']);
  assert.deepEqual([o.swiped(1, 3, 4), o.swiped(1, 40, -16), o.swiped(-1, 40, 16)], ['S', 'L', 'L'], 'a slanted swipe still says a side');
  assert.deepEqual([o.swiped(1, 40, 5), o.swiped(1, -40, 5), o.swiped(1, 11, 0)], ['S', 'S', 'S'], 'a level slide is straight');
  // Goldy's failed swipes (Dec 28): short ones, and ones 20 to 33 degrees from level.
  for (const long of [10.5, 12, 14, 30]) for (const deg of [20, 25, 33, 60, 90, 120, 147, 160]) {
    const [dx, dy] = [long * Math.cos((deg * Math.PI) / 180), long * Math.sin((deg * Math.PI) / 180)];
    assert.deepEqual([o.swiped(1, dx, -dy), o.swiped(1, dx, dy), o.swiped(-1, dx, -dy)], ['L', 'R', 'R'], `${long} px at ${deg}`);
  }
  for (const dir of [1, -1] as const) for (const w of ['L', 'S', 'R'] as const) assert.equal(o.wayTo([60, 60], o.markEnd([60, 60], w, dir, 9), dir), w);
  assert.ok(o.markEnd([60, 60], o.swiped(-1, 0, -30)!, -1, 9)[1] < 60, 'the mark is on the side that was swiped');
});

test('switching ends turns left into right, so the mark stays on the same side of the field', () => {
  const p = o.putMove(point(), a1, 1, { path: [[3, 46], [30, 20]], shots: [{ a: 1, b: 1, still: true, tx: 0, ty: 0, way: 'L' }] }, id);
  const q = switchEnds({ ...game([p]) }, 0).points[0];
  assert.equal(q.events.find((e) => e.shot)?.shot?.way, 'R');
});

test('switching ends turns a whole point, however far their first run went', () => {
  const p = go(point(), a1, [134, 20]);
  const [e] = switchEnds(game([p]), 0).points[0].events;
  assert.deepEqual([e.path![0], e.x], [150 - p.events[0].path![0], 16]);
});

/** Out, as the screen logs it. */
const hit = (p: Own, w: Who, t: number | undefined, made?: boolean): Own => {
  const when = o.nowIn(p, w, t);
  return { ...p, events: [...p.events, { id: id(), ...when, kind: 'out', ...w, ...o.hitAt(p, w, when), ...(made && { spotUnknown: undefined }) }] };
};
const lastOf = (p: Own) => p.events.at(-1)!;

test('shot off the break: before a run, on it, or just after Set, and the spot isn’t made up', () => {
  const drawn = o.putMove(point(), a1, 1, run([3, 46], [30, 20]), id);
  for (const p of [point(), drawn, o.setStep(point(), a1, 4000)]) {
    const q = hit(p, a1, 6000);
    assert.deepEqual([lastOf(q).phase, lastOf(q).beat, lastOf(q).spotUnknown], [0, 1, true]);
  }
  const set = hit(o.setStep(drawn, a1, 4000), a1, 6000);
  assert.deepEqual([lastOf(set).phase, lastOf(set).beat, lastOf(set).x, lastOf(set).spotUnknown], [0, 1, 30, undefined], 'Set says they got there');
  const there = computeStats([{ match: game([{ ...set, done: true, winner: 'B' }]) }], { teamId: 'up' });
  assert.deepEqual([there.heat.shotAt[0].x, there.heat.breakout[0].x, there.team!.lostByPhase[0]], [30, 30, 1]);
  const { players, team, heat } = computeStats([{ match: game([{ ...hit(drawn, a1, 6000), done: true, winner: 'B' }]) }], { teamId: 'up' });
  assert.equal(players.find((r) => r.playerId === 'a1')!.survivedBreakout, 0);
  assert.equal(team!.lostByPhase[0], 1);
  assert.deepEqual([heat.shotAt.length, heat.breakout.length], [0, 0], 'they never got there');
  const made = computeStats([{ match: game([{ ...hit(drawn, a1, 6000, true), done: true, winner: 'B' }]) }], { teamId: 'up' }).heat;
  assert.deepEqual([made.shotAt[0].x, made.breakout[0].x], [30, 30], 'unless the scout says so');
  const s = o.showOf(hit(drawn, a1, 6000));
  assert.ok(s.slots[0].short && s.slots[0].out! < s.slots[0].steps[0].lasts, 'the replay stops them partway');
});

test('where someone broke to says if they were hit on the way', () => {
  const drawn = o.putMove(point(), a1, 1, run([3, 46], [30, 20]), id);
  const to = (p: Point) => {
    const b = o.brokeTo(p, a1);
    return b && [b.run.x, b.run.y, b.short];
  };
  assert.deepEqual(to(o.setStep(drawn, a1, 4000)), [30, 20, false]);
  assert.deepEqual(to(hit(drawn, a1, 6000)), [30, 20, true]);
  assert.deepEqual(to(hit(drawn, a1, 6000, true)), [30, 20, false], 'unless the scout says they made it');
  assert.deepEqual(to(hit(o.putMove(go(point(), a1, [30, 20]), a1, 2, run([30, 20], [60, 20]), id), a1, 20000)), [30, 20, false], 'hit on a later run');
  assert.equal(to(point()), undefined);
  const moved = (beat: number, x: number): TrackEvent => ({ id: id(), kind: 'move', phase: 0, beat, ...a1, x, y: 20 });
  assert.deepEqual(to({ ...point(), steps: undefined, events: [moved(2, 60), moved(1, 30)] }), [30, 20, false], 'in a point with moments, the first one, however it was logged');
});

test('an out long after the first Set, or in someone’s bunker, is where they stood', () => {
  const p = hit(go(point(), a1, [30, 20], 4000), a1, 20000);
  assert.deepEqual([lastOf(p).phase, lastOf(p).beat, lastOf(p).x, lastOf(p).spotUnknown], [1, 2, 30, undefined]);
  const later = hit(o.putMove(go(point(), a1, [30, 20]), a1, 2, run([30, 20], [60, 20]), id), a1, 20000);
  assert.deepEqual([lastOf(later).phase, lastOf(later).spotUnknown], [1, true], 'on their way to the next one');
  assert.equal(o.hitRunning(later, lastOf(later)), true);
});

test('the bunker someone was running to isn’t one they were in, or shot from', () => {
  const p = { ...hit(o.putMove(point(), a1, 1, run([3, 46], [40, 20]), id), a1, 6000), done: true, winner: 'B' as const, clock: { '0:1': 0, end: 60000 } };
  assert.equal(o.spotsHeld(p, a1), undefined);
  assert.equal(o.maybeAt(p, a1, { t: 6000 }).length, 2);
  const card = bunkerCard(['one'], [{ id: 'one', x: 40, y: 20, r: 3 }], [{ match: game([p]) }]);
  assert.deepEqual([card.used, card.died], [0, 0]);
});

test('the clock stopped just before the result is the end of the point; anything after the stop leaves it unknown', () => {
  const p = go(point(), a1, [30, 20]);
  const run1 = { acc: 1000, at: 0 };
  const stop = { acc: 61000 };
  const paused = o.touchClock(p, run1, stop);
  assert.equal(o.lengthOf(paused), undefined);
  assert.equal(o.lengthOf(o.endClock(paused, 61000) as Own), 60000);
  const logged = o.afterStop(paused, { ...paused, events: [...paused.events] });
  assert.equal(o.lengthOf(o.endClock(logged, 61000) as Own), undefined, 'scouted after it');
  assert.equal(o.lengthOf(o.endClock(o.touchClock(paused, stop, { acc: 61000, at: 5 }), 90000) as Own), undefined, 'started again');
  const moved = o.touchClock(p, run1, { acc: 5000, at: 0 });
  assert.equal(o.lengthOf(o.endClock(o.touchClock(moved, { acc: 5000, at: 0 }, stop), 61000) as Own), undefined, 'moved before it');
  assert.equal(o.lengthOf(o.endClock(p, 41000) as Own), 40000);
});

test('a result tapped long after the point says who won, not how long it lasted', () => {
  const p = go(point(), a1, [30, 20]);
  const late = 1000 + 25 * 60000;
  const over = o.endClock(p, late);
  assert.equal(over.clock?.end, undefined);
  assert.equal(o.endClock({ ...over, done: true }, 61000).clock?.end, undefined, 'nor does changing it after the clock was put right');
  const paused = o.endClock(o.touchClock(p, { acc: 1000, at: 0 }, { acc: late }), late + 1000);
  assert.deepEqual([paused.clock?.end, paused.cut, paused.stopped], [undefined, undefined, undefined], 'stopped as late');
  assert.equal(o.lengthOf(o.endClock(p, 301000) as Own), 300000, 'a long point');
  const old = { ...p, done: true, winner: 'A' as const, clock: { '0:1': 1000, end: late } };
  const row = computeStats([{ match: game([old]) }], {}).players.find((r) => r.playerId === 'a1')!;
  assert.equal(lifeOf(row), undefined, 'saved that way in an older game');
});

test('Undo doesn’t bring back a stop as the point’s end once the clock has run again', () => {
  const stop = { acc: 61000 };
  const paused = o.touchClock(go(point(), a1, [30, 20]), { acc: 1000, at: 0 }, stop);
  const undone = (gameClock: object) => o.withClock(game([paused]), game([{ ...paused, stopped: undefined }], { gameClock } as Partial<Match>)).points[0];
  assert.equal(o.lengthOf(o.endClock(undone({ acc: 61000, at: 5 }), 90000) as Own), undefined, 'running again');
  assert.equal(o.lengthOf(o.endClock(undone({ acc: 70000 }), 70000) as Own), undefined, 'stopped again later');
  assert.equal(o.lengthOf(o.endClock(undone(stop), 61000) as Own), 60000, 'never started again');
});

test('Stats says when Life covers only some of their points', () => {
  const p = { ...hit(go(point(), a1, [30, 20]), a1, 38000), done: true, winner: 'B' as const, clock: { '0:1': 1000, end: 61000 } };
  const { steps: _, ...old } = { ...p, id: 'q' };
  const row = (ps: Point[]) => computeStats([{ match: game(ps) }], {}).players.find((r) => r.playerId === 'a1')!;
  assert.deepEqual([lifeText(row([p, old, old])), lifeOver(row([p, old, old])), lifeOver(row([p]))], ['0:38', '1 of 3', '']);
});

test('a plan’s lanes become ways when a point starts from it, and saving a scouted breakout keeps only the runs', () => {
  const e = { id: 'x', phase: 0 as const, beat: 1, kind: 'aim' as const, ...b1, x: 140, y: 40 };
  const [s, ...rest] = o.fromPlan(point(), [{ ...e, tx: 40, ty: 100, shot: { a: 1, b: 1 } }, { ...e, tx: 40, ty: 40 }]);
  assert.deepEqual([s.shot?.way, s.tx, rest.length], ['L', undefined, 0], 'a plain aim isn’t something seen');
  const p = o.putMove(point(), a1, 1, { path: [[3, 46], [30, 20]], shots: [{ a: 1, b: 1, still: true, tx: 0, ty: 0, way: 'L' }] }, id);
  const step = breakoutFromPoint(p, 'A', 'Us', 'l', 'x')!.slots[0].steps[0];
  assert.deepEqual([step.x, step.shots, step.tx], [30, undefined, undefined]);
});

test('an out before a player’s first Set is on the break, unless the point is clearly past it', () => {
  assert.equal(o.nowIn(point(), a1, 4000).phase, 0);
  assert.equal(o.nowIn(point(), a1, 31000).phase, 1);
  const p = go(go(point(), a2, [30, 90]), a2, [40, 90], 9000);
  assert.equal(o.nowIn(p, a1, 10000).phase, 1);
  assert.equal(o.nowIn({ ...p, beats: [1, 0, 1] }, a1, 10000).phase, 2);
});

const game = (points: Point[], more: Partial<Match> = {}): Match => ({ id: 'm', key: 'k', tournamentId: 't', teamA: 'up', teamB: 'op', pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, createdAt: 0, updatedAt: 0, ...more });

test('Life is real seconds, and unknown from video or a clock that was touched', () => {
  const p = { ...out(go(point(), a1, [30, 20]), a1, 38000), done: true, winner: 'B' as const, clock: { '0:1': 1000, end: 61000 } };
  assert.equal(o.aliveFor(p, a1), 38000);
  assert.equal(o.aliveFor(p, a2), 60000, 'still in at the end');
  const life = (q: Point) => computeStats([{ match: game([q]) }], {}).players.find((r) => r.playerId === 'a1')!;
  assert.equal(lifeText(life(p)), '0:38');
  assert.equal(lifeOf(life({ ...p, cut: true })), undefined);
  assert.equal(lifeOf(life(o.asFilm(p))), undefined);
});

test('kill credit at a bunker needs the shooter to have been nowhere else', () => {
  const spots = [{ id: 'one', x: 40, y: 20, r: 3 }, { id: 'two', x: 70, y: 20, r: 3 }];
  let p = go(go(point(), a1, [40, 20]), a1, [70, 20], 30000);
  const at = (t: number | undefined) => bunkerCard(['one'], spots, [{ match: game([{ ...out(p, b1, t, a1), done: true, winner: 'A' }]) }]);
  p = { ...p, steps: { 'A:a1': [null, 30000] } };
  assert.equal(at(40000).kills, 0, 'shot well after they left');
  const near = at(32000);
  assert.deepEqual([near.kills, near.unknown.shooterSpot], [0, 1], 'could have been either');
  // Logged with a known time before they moved up.
  const early = { ...out(p, b1, undefined, a1), done: true, winner: 'A' as const };
  early.events = early.events.map((e: TrackEvent) => (e.kind === 'out' ? { ...e, t: 15000 } : e));
  assert.equal(bunkerCard(['one'], spots, [{ match: game([early]) }]).kills, 1);
});

test('two scouts’ copies: each player keeps their own times, with no order between copies', () => {
  const base = { watching: 'A' as const };
  const x = game([{ ...go(go(point(), a1, [30, 20]), a1, [50, 20], 10000), done: true, winner: 'A' }], base);
  const y = game([{ ...go(go(point(), b1, [120, 20]), b1, [100, 20], 40000), done: true, winner: 'A' }], { id: 'm2', watching: 'B' });
  const p = combine([x, y]).match.points[0] as Own;
  assert.deepEqual([p.steps['A:a1'], p.steps['B:b1']], [[null, 10000], [null, 40000]]);
  assert.equal(o.orderOf(o.stepTap(p, a1, 2), o.stepTap(p, b1, 2)), undefined);
  assert.equal(o.lengthOf(p), undefined);
  // An older copy's moments become that player's own order, with no times.
  const { steps: _, ...old } = point();
  const z = game([{ ...old, done: true, winner: 'A', beats: [2, 1, 0], events: [{ id: 'q', kind: 'move', phase: 0, beat: 2, ...b1, x: 120, y: 20 }, { id: 'r', kind: 'move', phase: 1, beat: 1, ...b1, x: 100, y: 20 }] }], { id: 'm3', watching: 'B' });
  const mixed = combine([x, z]).match.points[0] as Own;
  assert.deepEqual(ends(mixed, b1).map(([k]) => k), [2, 3]);
  assert.ok(mixed.steps['B:b1'].every((t) => t === null));
});

test('talk lands on each player’s own steps: a live run is set, a retold one has no time', () => {
  const said = (kind: 'move' | 'out', w: Who, x: number, phase: 0 | 1 | 2 = 1): TrackEvent => ({ id: id(), kind, ...w, phase, beat: 900, x, y: 30, ...(kind === 'move' && { path: [0, 0, x, 30] }) });
  let p = o.fromTalk(point(), [said('move', a1, 30)], true, 3000);
  assert.deepEqual(p.steps['A:a1'], [null], 'the first one is the breakout');
  p = o.fromTalk(p, [said('move', a1, 50), said('out', b1, 0)], true, 20000);
  assert.deepEqual(p.steps['A:a1'], [null, 20000]);
  assert.deepEqual(p.events.find((e) => e.beat === 2)!.path, [30, 30, 50, 30], 'runs on from where they were');
  assert.equal(p.events.at(-1)!.t, 20000);
  const told = o.fromTalk(point(), [said('out', b1, 0, 0), said('move', a1, 50, 1)], false);
  assert.deepEqual([told.events[0].phase, told.events[0].beat, told.events[0].t], [0, 1, undefined]);
  assert.deepEqual([told.events[1].beat, told.steps['A:a1']], [2, [null, null]], 'their breakout wasn’t told, so it stays empty');
});

test('the replay goes by real times, and marks what has no known order', () => {
  let p = go(go(go(point(), a1, [30, 20]), a2, [30, 90]), b1, [120, 20]);
  p = go(go(p, a1, [40, 20], 20000), a2, [40, 90], 22000);
  p = out(p, b1, 40000);
  const s = o.showOf(p);
  assert.ok(s.timed);
  assert.deepEqual(s.slots.slice(0, 2).map((q) => q.steps[1].from), [20, 20], 'close taps start together');
  assert.ok(s.unsure.some(([x, y]) => x === 20 && y > 20) && !s.unsure.some(([x, y]) => x <= 40 && y >= 40));
  assert.equal(s.slots[2].out, 40);
  const film = o.showOf(o.asFilm(p));
  assert.ok(!film.timed && film.unsure.length > 0);
});

test('Undo names Set, and finds the player a change was about', () => {
  const p = go(point(), a1, [30, 20]);
  const q = o.setStep(p, a2, undefined);
  assert.equal(lastChange(game([p]), game([q]), 0, () => 'x'), 'Set');
  assert.deepEqual(o.whoChanged(p, q), a2);
  assert.deepEqual(o.whoChanged(q, out(q, b1, 3000)), b1);
});

test('only a file with these points needs the new Dodgy', () => {
  assert.equal(made([], [game([point()])]).data, 3);
  assert.equal(made([], [game([{ ...point(), steps: undefined }])]).data, 1);
  assert.throws(() => checkMade({ made: made([], [game([point()])]) }, 2), /newer version/);
});

test('where someone stands goes by their steps, even if close-out was marked and taken back', () => {
  let p = go(point(), a1, [30, 20]);
  p = { ...go({ ...p, beats: [1, 0, 1] }, a1, [50, 20], 8000), beats: [1, 0, 0] };
  p = out(go(p, a1, [70, 20], 16000), a1, 30000);
  const e = p.events.find((q) => q.kind === 'out')!;
  assert.deepEqual([e.x, e.y], [70, 20]);
});

test('a clock moved during the point leaves no order, no times, and no kill credit made from them', () => {
  const p = { ...out(go(go(point(), a1, [30, 20]), a1, [50, 20], 5000), b1, 67000, a1), cut: true };
  assert.equal(o.orderOf(o.stepTap(p, a1, 2), o.outTap(p, p.events.at(-1)!)), undefined);
  assert.equal(o.savedTime(p, 90000), null);
  assert.equal(o.maybeAt(p, a1, o.outTap(p, p.events.at(-1)!)).length, 2, 'they may have been at either spot');
  assert.ok(!o.showOf(p).timed);
  const both = combine([game([{ ...p, id: 'x' }], { id: 'm1' }), game([{ ...go(point(), a2, [30, 90]), id: 'y' }], { id: 'm2' })]).match.points[0] as Own;
  assert.ok(Object.values(both.steps).flat().every((t) => t === null) && both.events.every((e) => e.t === undefined));
});

test('two outs on the break have no known order in the replay', () => {
  let p = go(go(point(), a1, [30, 20]), a2, [90, 90]);
  p = { ...p, events: p.events.concat([a2, a1].map((w, i) => ({ id: 'o' + i, kind: 'out' as const, phase: 0 as const, beat: 1, ...w, x: 0, y: 0, t: 3000 + i * 9000 }))) };
  const s = o.showOf(p);
  const [x, y] = [s.slots[0].out!, s.slots[1].out!].sort((m, n) => m - n);
  assert.ok(x < y && s.unsure.some(([f, t]) => f <= x && t > y));
});

test('a breakout drawn after that player’s out is still the breakout', () => {
  const p = { ...point(), events: [{ id: 'o', kind: 'out' as const, phase: 1 as const, beat: 1, ...a1, x: 3, y: 46 }] };
  assert.equal(o.putMove(p, a1, 1, run([3, 46], [30, 20]), id).events.find((e) => e.kind === 'move')!.phase, 0);
});

test('a point with no watch marks is counted as unmarked, and gives no held time; one with marks still counts', () => {
  const p = { ...go(point(), a1, [40, 20]), done: true, winner: 'A' as const, clock: { '0:1': 0, end: 60000 } };
  const card = (q: Point) => bunkerCard(['one'], [{ id: 'one', x: 40, y: 20, r: 3 }], [{ match: game([q]) }]);
  assert.deepEqual([card(p).points, card(p).unmarked, card(p).w.only], [1, 1, 0]);
  const marked = card({ ...p, watch: [{ from: 0 }] });
  assert.deepEqual([marked.unmarked, marked.w.only], [0, 1]);
});

test('A live point keeps the time of day it began and ended, once each', () => {
  const T = 1.8e12;
  const p = o.beginAt(point(), T);
  assert.equal(p.began, T);
  assert.equal(o.beginAt(p, T + 5000).began, T, 'started again after picking players: the first start stays');
  const over = o.endAtTime(o.endClock(p, 61000), T + 60000);
  assert.equal(over.ended, T + 60000);
  assert.equal(o.endAtTime(over, T + 900000).ended, T + 60000, 'a changed result later keeps the real end');
});

test('The clock stopped at the end says when the point ended, not the late tap on the result', () => {
  const T = 1.8e12;
  const paused = o.touchClock(o.beginAt(point(), T), { acc: 0, at: 0 }, { acc: 61000 });
  assert.equal(o.endAtTime(o.endClock(paused, 61000), T + 90000).ended, T + 60000);
  // A clock that was moved says nothing about it, so it's the tap.
  const moved = o.touchClock(o.beginAt(point(), T), { acc: 0, at: 0 }, { acc: 5000, at: 9 });
  assert.equal(o.endAtTime(o.endClock(moved, 20000), T + 90000).ended, T + 90000);
});

test('Nothing makes up a time of day: not from video, and not for a point from before v3.94', () => {
  const T = 1.8e12;
  assert.equal(o.beginAt(point({ film: true }), T).began, undefined);
  const film = o.asFilm(o.endAtTime(o.beginAt(point(), T), T + 1000) as Own);
  assert.deepEqual([film.began, film.ended], [undefined, undefined]);
  assert.equal('ended' in o.endAtTime(point(), T), false);
});

test('The time of day a point began goes along in a file, and through combining', () => {
  const m = (cid: string, began?: number) => ({ id: cid, key: 'k', tournamentId: 't', teamA: 'x', teamB: 'y', pitA: 'left', points: [point({ done: true, winner: 'A', began })], timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1 }) as Match;
  const sent = cleanMatch(JSON.parse(JSON.stringify(m('c1', 1.8e12))))!;
  assert.equal(sent.points[0].began, 1.8e12);
  assert.equal(combine([sent, m('c2')]).match.points[0].began, 1.8e12);
});

test('A point started over from video loses the times it had live', () => {
  const T = 1.8e12;
  const live = { ...go(go(o.beginAt(point(), T), a1, [30, 20]), a1, [50, 20], 9000), started: false, cut: true };
  const film = o.beginAt({ ...live, started: true, film: true }, T + 60000);
  assert.deepEqual([film.began, film.clock, film.steps['A:a1']], [undefined, undefined, [null, null]]);
  assert.equal('ended' in o.endAtTime(film, T + 90000) && o.endAtTime(film, T + 90000).ended, undefined);
});

test('A point started over with no start saved doesn’t take the late tap for its start', () => {
  assert.equal(o.beginAt(point({ cut: true }), 1.8e12).began, undefined);
});
