import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineUp, pointSlots, startScores } from './pointMatch.ts';

const pts = (w: string) => [...w].map((c) => ({ winner: c === 'A' ? 'A' : c === 'B' ? 'B' : 'none' }) as const);

test('the score at each point’s start is counted from earlier points', () => {
  assert.deepEqual(startScores(pts('AAB')), [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(startScores(pts('A-B')), [[0, 0], [1, 0], [1, 0]]);
});

test('a scoreboard fix wins, and counting carries on from it', () => {
  assert.deepEqual(startScores([{ winner: 'A' }, { winner: 'B', start: [2, 0] }, { winner: 'A' }]), [[0, 0], [2, 0], [2, 1]]);
});

test('identical copies line up point for point', () => {
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: pts('AAB') }]), [[0, 0], [1, 1], [2, 2]]);
});

test('a copy that missed a point leaves a gap instead of shifting the rest', () => {
  // The second copy missed point 2 (1-0), and fixed its score to the board for the next one.
  const missed = [{ winner: 'A' as const }, { winner: 'B' as const, start: [2, 0] as [number, number] }];
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: missed }]), [[0, 0], [1, -1], [2, 1]]);
});

test('copies with the same number of points line up as they are, even if one forgot a winner', () => {
  assert.deepEqual(pointSlots([{ points: pts('AAB') }, { points: [{ winner: 'A' }, {}, { winner: 'B' }] }]), [[0, 0], [1, 1], [2, 2]]);
});

test('who won tells which point was missed, even with no score to go by', () => {
  assert.deepEqual(pointSlots([{ points: pts('A-B') }, { points: pts('AB') }]), [[0, 0], [1, -1], [2, 1]]);
  assert.deepEqual(pointSlots([{ points: pts('A-BA') }, { points: pts('A-A') }]), [[0, 0], [1, 1], [2, -1], [3, 2]]);
});

test('a point only another copy has is put in score order', () => {
  assert.deepEqual(pointSlots([{ points: pts('A') }, { points: pts('AB') }]), [[0, 0], [-1, 1]]);
});

// Points two minutes apart, 80 seconds long, as [start, winner].
const T = 1.8e12;
const timed = (list: Array<[number, string]>, off = 0) => ({ points: list.map(([n, w]) => ({ winner: w as 'A' | 'B', began: T + n * 180_000 + off, ended: T + n * 180_000 + 80_000 + off })) });

test('points played at the same time are the same one, whatever was missed or marked', () => {
  const x = timed([[0, 'A'], [1, 'A'], [3, 'B'], [4, 'A']]);
  const y = timed([[1, 'B'], [2, 'A'], [3, 'B'], [4, 'A']], 4000);
  assert.deepEqual(pointSlots([x, y]), [[0, -1], [1, 0], [-1, 1], [2, 2], [3, 3]]);
});

test('a very short point tapped late is still one point', () => {
  const at = (s: number, len: number) => ({ points: [{ winner: 'A' as const, began: T + s, ended: T + s + len }] });
  assert.deepEqual(pointSlots([at(0, 8000), at(20000, 3000)]), [[0, 0]]);
});

test('a phone with the wrong time is slid into place', () => {
  const x = timed([[0, 'A'], [1, 'A'], [2.5, 'B'], [3.9, 'A'], [5, 'B']]);
  const y = timed([[1, 'A'], [2.5, 'B'], [3.9, 'A'], [5, 'B']], 420_000);
  const { slots, off } = lineUp([x, y]);
  assert.deepEqual(slots, [[0, -1], [1, 0], [2, 1], [3, 2], [4, 3]]);
  assert.deepEqual(off, [0, -420_000]);
});

test('a copy from before start times joins the timed ones by what was logged', () => {
  const x = timed([[0, 'A'], [1, 'B'], [2, 'A']]);
  assert.deepEqual(pointSlots([{ points: pts('AA') }, x]), [[0, 0], [-1, 1], [1, 2]]);
});

test('breakouts tell two points apart, from each team’s own end', () => {
  const run = (sideA: 'left' | 'right', x: number, y: number) => ({ sideA, winner: undefined, events: [{ id: 'e', kind: 'move' as const, phase: 0 as const, beat: 1, team: 'A' as const, player: 'p', x: sideA === 'left' ? x : 150 - x, y }] });
  const [a, b, c] = [[30, 20], [50, 90], [40, 60]] as const;
  assert.deepEqual(pointSlots([{ points: [run('left', ...a), run('left', ...b), run('left', ...c)] }, { points: [run('right', ...b), run('left', ...c)] }]), [[0, -1], [1, 0], [2, 1]]);
});

test('the empty point waiting at the end isn’t taken for one that was played', () => {
  const wait = { winner: undefined, events: [] };
  assert.deepEqual(pointSlots([{ points: [...pts('AB'), wait] }, { points: [...pts('A'), wait] }]), [[0, 0], [1, -1], [2, 1]]);
});

test('points at an even pace: a wrong clock isn’t slid one point too far', () => {
  const games = 'ABBAB'.split('').map((w, i) => [i, w] as [number, string]);
  assert.deepEqual(lineUp([timed(games), timed(games.slice(1), 420_000)]).slots, [[0, -1], [1, 0], [2, 1], [3, 2], [4, 3]]);
});

test('with as many points in each, a wrong or missing winner doesn’t shift anything', () => {
  for (const w of ['AB-AB', 'ABABB', 'A-AAB']) assert.deepEqual(pointSlots([{ points: pts('ABAAB') }, { points: pts(w) }]), [0, 1, 2, 3, 4].map((i) => [i, i]), w);
});

test('one point with no time doesn’t cost the rest of that log its times', () => {
  const x = timed([[0, 'A'], [1, 'A'], [2, 'A'], [3, 'A'], [4, 'A']]);
  const y = timed([[0, 'A'], [2, 'A'], [3, 'A'], [4, 'A']]);
  const film = { ...y, points: y.points.map((p, i) => (i === 2 ? { winner: p.winner } : p)) };
  assert.deepEqual(pointSlots([x, film]), [[0, 0], [1, -1], [2, 1], [3, 2], [4, 3]]);
});

test('a point left by going back to picking players isn’t a point yet', () => {
  const next = { events: [], started: false };
  assert.deepEqual(pointSlots([{ points: [...pts('AB'), { ...next, started: undefined }] }, { points: [...pts('AB'), next] }]), [[0, 0], [1, 1], [2, 2]]);
});

/** Points at these seconds, 80 seconds long, as [start, winner]. */
const at = (list: Array<[number, string, object?]>) => ({ points: list.map(([s, w, more]) => ({ winner: w as 'A' | 'B', began: T + s * 1000, ended: T + s * 1000 + 80_000, ...more })) });

test('a point tapped in after it was played is still one point, whoever was late', () => {
  const live = at([[0, 'A'], [200, 'B'], [400, 'A'], [600, 'B'], [800, 'A']]);
  const late = at([[0, 'A'], [200, 'B'], [530, 'A'], [600, 'B'], [800, 'A']]);
  for (const both of [[live, late], [late, live]]) {
    const { slots, doubts } = lineUp(both);
    assert.deepEqual([slots, doubts], [[[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]], []]);
  }
  assert.deepEqual([...lineUp([live, late]).late], ['2:1'], 'and its times are left out');
  assert.deepEqual([...lineUp([late, live]).late], ['2:0']);
  // The last point, with a third scout who saw it live.
  const end = at([[0, 'A'], [200, 'B'], [400, 'A'], [600, 'B'], [930, 'A']]);
  assert.deepEqual(pointSlots([end, live, live]), [0, 1, 2, 3, 4].map((i) => [i, i, i]));
});

test('two real points that each scout has one of are never joined unasked', () => {
  // One missed the third point, the other the fourth, and the same team won both.
  const x = at([[0, 'A'], [200, 'B'], [600, 'A'], [800, 'A']]);
  const y = at([[0, 'A'], [200, 'B'], [400, 'A'], [800, 'A']]);
  const { slots, doubts } = lineUp([x, y]);
  assert.deepEqual(slots, [[0, 0], [1, 1], [-1, 2], [2, -1], [3, 3]]);
  assert.deepEqual(doubts.map((d) => [d.slot, d.one]), [[3, false]]);
  // Said to be one, then said to be two.
  assert.deepEqual(lineUp([x, y], () => true).slots, [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.deepEqual(lineUp([x, y], () => false).slots, slots);
  // Another winner too: nothing to ask.
  assert.deepEqual(lineUp([x, at([[0, 'A'], [200, 'B'], [400, 'B'], [800, 'A']])]).doubts, []);
});

test('a scoreboard set at both, or the breakouts, settle it without asking', () => {
  const run = (x: number) => ['1', '2'].map((player) => ({ kind: 'move', phase: 0, team: 'A', player, x, y: 20 }));
  const pair = (one: object, two: object) => lineUp([at([[0, 'A'], [200, 'B'], [650, 'A', one], [800, 'A']]), at([[0, 'A'], [200, 'B'], [400, 'A', two], [800, 'A']])]);
  assert.deepEqual([pair({ start: [1, 1] }, { start: [1, 1] })].map((r) => [r.slots.length, r.doubts.length]), [[4, 0]]);
  assert.deepEqual([pair({ start: [2, 1] }, { start: [1, 1] })].map((r) => [r.slots.length, r.doubts.length]), [[5, 0]]);
  assert.deepEqual([pair({ sideA: 'left', events: run(40) }, { sideA: 'left', events: run(41) })].map((r) => [r.slots.length, r.doubts.length]), [[4, 0]]);
  assert.deepEqual([pair({ sideA: 'left', events: run(40) }, { sideA: 'left', events: run(60) })].map((r) => [r.slots.length, r.doubts.length]), [[5, 0]]);
});

test('two points close together aren’t joined when what was logged says otherwise', () => {
  const run = (y: number) => ({ sideA: 'left', events: ['1', '2', '3'].map((player) => ({ kind: 'move', phase: 0, team: 'A', player, x: 30, y })) });
  // Bo tapped the third point in late, 40 seconds before the fourth began, and missed that one.
  const ann = at([[0, 'A', run(10)], [180, 'B', run(30)], [360, 'A', run(50)], [540, 'B', run(70)], [720, 'A', run(90)]]);
  const bo = (w: string, more?: object) => at([[0, 'A', run(10)], [180, 'B', run(30)], [500, w, more], [720, 'A', run(90)]].map(([s, x, r]) => [s, x, { ended: T + (s as number) * 1000 + 25_000, ...(r as object) }]) as Array<[number, string, object]>);
  const third = [[0, 0], [1, 1], [2, 2], [3, -1], [4, 3]];
  for (const w of ['A', 'B']) {
    const { slots, doubts } = lineUp([ann, bo(w, run(50))]);
    assert.deepEqual([slots, doubts], [third, []], `its breakouts say which, whoever won (${w})`);
  }
  // Only who won differs, in a point that close: it's asked, and never joined unasked.
  const two = [at([[0, 'A'], [180, 'B'], [540, 'B'], [720, 'A']]), at([[0, 'A'], [180, 'B'], [500, 'A', { ended: T + 525_000 }], [720, 'A']])];
  const { slots, doubts } = lineUp(two);
  assert.deepEqual([slots.length, doubts.map((d) => d.one)], [5, [false]]);
});
