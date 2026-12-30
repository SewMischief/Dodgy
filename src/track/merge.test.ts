// Combining scouts' copies of a game, player by player (merge.ts and blend.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point, TrackEvent } from './types';
import type { Own } from './ownSteps';
import type { Way } from './runs';

const { begun, combine, keepAnswers } = await import('./merge.ts');
const { cleanMatch } = await import('../lib/importCheck.ts');
const { computeStats } = await import('./stats.ts');
const o = await import('./ownSteps.ts');

// ---- Made-up bunkers and logs ----
const SPOT = { snake1: [40, 105], snake2: [55, 105], dorito1: [40, 12], dorito2: [55, 12], home: [15, 60], can: [30, 40] } as const;
type Name = keyof typeof SPOT;
const spots = Object.entries(SPOT).map(([id, [x, y]]) => ({ id, x, y, r: 2 }));
// The other end's bunkers, the same ones mirrored.
const field = { spots: [...spots, ...spots.map((s) => ({ ...s, id: s.id + "'", x: 150 - s.x }))], name: (x: number, y: number) => Object.entries(SPOT).find(([, [a, b]]) => Math.hypot(a - x, b - y) < 5)?.[0] };
const T = 1.8e12;
let n = 0;
/** What one scout did, in order: a run or shot, with when it was Set (seconds), a Set with nothing drawn, or an out (`same` = in the step they last did something in, before it was Set). */
type Did = [Name, number?, { way?: Way; dx?: number }?] | { missed: true } | { shoot: Way; t: number } | { out: 0 | 1; t?: number; by?: string; unknown?: true; same?: true } | { top: true; phase?: 0 | 1 };
type Log = Record<string, Did[]>;

function point(log: Log, { at = 0, ...more }: Partial<Point> & { at?: number | null } = {}): Own {
  const p: Own = { id: 'p' + n++, sideA: 'left', lineupA: ['1', '2', '3', '4', '5'], lineupB: ['6'], beats: [1, 0, 0], started: true, done: true, winner: 'A', events: [], steps: {}, clock: { '0:1': 0, end: 90_000 }, ...(at !== null && { began: T + at * 1000, ended: T + at * 1000 + 90_000 }), ...more };
  for (const [player, did] of Object.entries(log)) {
    const team = player === '6' ? ('B' as const) : ('A' as const);
    let step = 0;
    let xy: [number, number] = [3, 60];
    const steps: Array<number | null> = [];
    const base = () => ({ id: 'e' + n++, team, player, phase: (step > 1 ? 1 : 0) as 0 | 1, beat: step });
    const add = (e: Partial<TrackEvent>) => p.events.push({ ...base(), x: xy[0], y: xy[1], ...e } as TrackEvent);
    for (const d of did) {
      if ('top' in d) {
        add({ kind: 'note', fact: 'top', text: 'Shot over the top', phase: d.phase ?? base().phase, beat: Math.max(1, step), ...(!step && { spotUnknown: true }) });
        continue;
      }
      if ('out' in d) {
        const beat = d.out ? step + (d.same ? 0 : 1) : 1;
        add({ kind: 'out', phase: d.out, beat, ...(d.t !== undefined && { t: d.t * 1000 }), ...(d.by && { by: { team: 'B', player: d.by } }), ...(d.unknown && { spotUnknown: true }) });
        continue;
      }
      step++;
      const t = 'missed' in d ? undefined : 'shoot' in d ? d.t : d[1];
      steps.push(step === 1 || t === undefined ? null : t * 1000);
      if ('missed' in d) continue;
      if ('shoot' in d) add({ kind: 'aim', shot: { a: 0, b: 0, still: true, way: d.shoot } });
      else {
        const [x, y] = SPOT[d[0]];
        const to: [number, number] = [x + (d[2]?.dx ?? 0), y];
        add({ kind: 'move', x: to[0], y: to[1], path: [...xy, ...to] });
        xy = to;
        if (d[2]?.way) add({ kind: 'aim', shot: { a: 0, b: 0, still: true, way: d[2].way } });
      }
    }
    p.steps[`${team}:${player}`] = steps;
  }
  return p;
}
let made = 0;
const copy = (name: string, points: Point[], more: Partial<Match> = {}) =>
  ({ id: name, key: 'k', tournamentId: 't', teamA: 'x', teamB: 'y', pitA: 'left', staffName: name, points, timeoutsA: 0, timeoutsB: 0, createdAt: ++made, updatedAt: 1, ...more }) as Match;
/** One point, as each scout logged it. */
const point1 = (...logs: Log[]) => combine(logs.map((l, i) => copy('s' + (i + 1), [point(l, { at: i })])), field);
const went = (p: Point, player = '1') => p.events.filter((e) => e.kind === 'move' && e.player === player).sort((a, b) => a.beat - b.beat).map((e) => field.name(e.x, e.y));
const w1 = { team: 'A' as const, player: '1' };

test('scouts fill each other’s gaps, and only the leading one’s times are kept', () => {
  const c = point1({ 1: [['snake1'], ['snake2', 40]] }, { 1: [['snake1'], ['can', 20], ['snake2', 41]] });
  const p = c.match.points[0] as Own;
  assert.deepEqual(went(p), ['snake1', 'can', 'snake2']);
  assert.deepEqual(p.steps['A:1'], [null, null, 40_000]);
  assert.equal(c.conflicts.length, 0);
  assert.equal(o.spotsHeld(p, w1), undefined, 'how long they held each isn’t known');
});

test('the same bunker is one step, whichever side of it each scout tapped', () => {
  const p = point1({ 1: [['dorito1', undefined, { dx: -3 }], ['dorito2', 30, { dx: -3 }]] }, { 1: [['dorito1', undefined, { dx: 3 }], ['dorito2', 36, { dx: 4 }]] }).match.points[0];
  assert.deepEqual(went(p), ['dorito1', 'dorito2']);
});

test('a player only one scout logged is in the combined game, just as logged', () => {
  const p = point1({ 1: [['snake1']] }, { 2: [['dorito1'], ['dorito2', 25]] }).match.points[0] as Own;
  assert.deepEqual([went(p, '1'), went(p, '2')], [['snake1'], ['dorito1', 'dorito2']]);
  assert.deepEqual(p.steps['A:2'], [null, 25_000]);
  assert.deepEqual(p.from, { 'A:1': 's1', 'A:2': 's2' });
});

test('more than half wins a breakout, and one against one is left out until someone picks', () => {
  const [snake, dorito]: Log[] = [{ 1: [['snake1']] }, { 1: [['dorito1']] }];
  assert.deepEqual([went(point1(dorito, snake, snake).match.points[0]), point1(dorito, snake, snake).conflicts.length], [['snake1'], 0]);
  const copies = [copy('s1', [point(snake)]), copy('s2', [point(dorito, { at: 2 })])];
  const c = combine(copies, field);
  const p = c.match.points[0] as Own;
  assert.deepEqual(went(p), []);
  assert.deepEqual(p.open, { 'A:1': { spot: true } });
  assert.deepEqual(c.conflicts.map((k) => [k.chosen, k.settled, k.options.map((q) => q.text)]), [['', false, ['snake1', 'dorito1']]]);
  assert.deepEqual(o.maybeAt(p, w1, { t: 5000 }), []);
  const after = combine([{ ...copies[0], picks: { [c.conflicts[0].id]: 's2' } }, copies[1]], field);
  assert.deepEqual([went(after.match.points[0]), after.match.points[0].open, after.conflicts[0].chosen, after.conflicts[0].settled], [['dorito1'], undefined, 's2', true]);
});

test('a scout who missed the breakout and Set the next spot first isn’t a vote against it', () => {
  const c = point1({ 1: [['snake2']] }, { 1: [['snake1'], ['snake2', 30]] });
  assert.deepEqual([went(c.match.points[0]), c.conflicts.length], [['snake1', 'snake2'], 0]);
});

test('two bunkers at the same moment can’t both be right; well apart, they moved', () => {
  const a: Log = { 1: [['home'], ['snake1', 30]] };
  const b: Log = { 1: [['home'], ['dorito1', 33]] };
  const c = point1(a, b);
  assert.deepEqual([went(c.match.points[0]), c.match.points[0].open], [['home'], { 'A:1': { spot: true } }]);
  assert.deepEqual(c.conflicts[0].options.map((q) => q.text), ['snake1', 'dorito1']);
  assert.deepEqual(went(point1(a, b, b).match.points[0]), ['home', 'dorito1']);
  assert.deepEqual(went(point1(a, { 1: [['home'], ['dorito1', 60]] }).match.points[0]), ['home', 'snake1', 'dorito1']);
  assert.deepEqual(went(point1(a, { 1: [['home'], ['snake1', 28], ['snake2', 34]] }).match.points[0]), ['home', 'snake1', 'snake2'], 'one scout saw both');
});

test('eight seconds apart may be a quick move, so nobody is outvoted', () => {
  const b: Log = { 1: [['home'], ['dorito1', 38]] };
  assert.ok(point1({ 1: [['home'], ['snake1', 30]] }, b, b).match.points[0].open);
});

test('shots on both sides of a bunker are both kept', () => {
  const p = point1({ 1: [['snake1', undefined, { way: 'L' }]] }, { 1: [['snake1', undefined, { way: 'R' }]] }).match.points[0];
  assert.deepEqual(p.events.flatMap((e) => e.shot?.way ?? []), ['L', 'R']);
  assert.deepEqual(went(p), ['snake1']);
});

test('an out one scout missed still counts, with no time, and no made-up spot', () => {
  const c = point1({ 1: [['snake1'], ['snake2', 20]] }, { 1: [{ out: 1, t: 50 }] });
  const out = c.match.points[0].events.find((e) => e.kind === 'out')!;
  assert.deepEqual([c.conflicts.length, out.t, out.spotUnknown, out.beat], [0, undefined, true, 3]);
  assert.equal(o.aliveFor(c.match.points[0] as Own, w1), undefined);
});

test('out against still playing later is a disagreement, and neither out nor survived until it’s settled', () => {
  const copies = [copy('s1', [point({ 1: [['snake1'], { out: 1, t: 20 }] })]), copy('s2', [point({ 1: [['snake1'], ['snake2', 45]] }, { at: 1 })])];
  const c = combine(copies, field);
  assert.deepEqual(c.conflicts[0].options.map((q) => q.text), ['Out', 'Still in after that']);
  const r = () => computeStats([{ match: c.match, tour: undefined }], {}).players.find((x) => x.playerId === '1')!;
  assert.deepEqual([r().died, r().survived, r().timedPoints], [0, 0, 0]);
  const pick = (id: string) => combine([{ ...copies[0], picks: { [c.conflicts[0].id]: id } }, copies[1]], field).match.points[0];
  assert.deepEqual([pick('s1').events.some((e) => e.kind === 'out'), went(pick('s1'))], [true, ['snake1']]);
  assert.deepEqual([pick('s2').events.some((e) => e.kind === 'out'), went(pick('s2')), pick('s2').open], [false, ['snake1', 'snake2'], undefined]);
});

test('out on the break or later: out either way, and shown to settle', () => {
  const c = point1({ 1: [['snake1'], { out: 0, t: 4 }] }, { 1: [['snake1'], { out: 1, t: 9, by: '6' }] });
  const outs = c.match.points[0].events.filter((e) => e.kind === 'out');
  assert.deepEqual([outs.length, outs[0].by?.player], [1, '6']);
  assert.deepEqual(c.conflicts[0].options.map((q) => q.text), ['Out on the break', 'Out later']);
});

test('an out from a spot that was outvoted moves to where they were', () => {
  const p = point1({ 1: [['dorito1'], { out: 1, t: 30 }] }, { 1: [['snake1']] }, { 1: [['snake1']] }).match.points[0];
  const out = p.events.find((e) => e.kind === 'out')!;
  assert.equal(field.name(out.x, out.y), 'snake1');
});

test('steps with no time keep their own scout’s order, and nobody else’s are put between them', () => {
  const c = combine([copy('s1', [point({ 1: [['home'], ['can'], ['snake2']] })]), copy('s2', [point({ 1: [['home'], ['snake1', 30]] }, { at: 1 })])], field);
  assert.deepEqual(went(c.match.points[0]), ['home', 'can', 'snake2']);
});

test('copies with no start times only fill what has a known order', () => {
  const c = combine([copy('s1', [point({ 1: [['home'], ['can', 20]], 2: [['dorito1']] }, { at: null })]), copy('s2', [point({ 1: [['home'], ['snake1', 30]], 2: [['dorito1'], ['dorito2', 30]] }, { at: null })])], field);
  assert.deepEqual([went(c.match.points[0]), went(c.match.points[0], '2')], [['home', 'can'], ['dorito1', 'dorito2']]);
});

test('a scout with the wrong start side is turned round, not a disagreement', () => {
  const right = point({ 1: [['snake1', undefined, { way: 'L' }]] }, { at: 1 });
  const wrong: Point = { ...right, id: 'w', sideA: 'right', events: right.events.map((e) => ({ ...e, id: e.id + 'w', x: 150 - e.x, ...(e.path && { path: e.path.map((v, i) => (i % 2 ? v : 150 - v)) }), ...(e.shot && { shot: { ...e.shot, way: 'R' as const } }) })) };
  const c = combine([copy('s1', [wrong]), copy('s2', [right]), copy('s3', [point({ 1: [['snake1']] }, { at: 2 })])], field);
  assert.equal(c.conflicts.length, 0);
  assert.equal(c.match.points[0].sideA, 'left');
  assert.deepEqual([went(c.match.points[0]), c.match.points[0].events.flatMap((e) => e.shot?.way ?? [])], [['snake1'], ['L']]);
});

test('a scout who missed a point, or marked the wrong winner, doesn’t shift the rest', () => {
  const all = [0, 1, 2, 3].map((i) => ({ at: i * 300, winner: i % 2 ? ('B' as const) : ('A' as const) }));
  const log = (i: number): Log => ({ 1: [[i % 2 ? 'snake1' : 'dorito1']] });
  const c = combine([copy('s1', all.map((m, i) => point(log(i), m))), copy('s2', all.slice(1).map((m, i) => point(log(i + 1), i ? m : { ...m, winner: 'A' }))), copy('s3', all.map((m, i) => point(log(i), m)))], field);
  assert.deepEqual(c.match.points.map((p) => [p.winner, went(p)[0]]), [['A', 'dorito1'], ['B', 'snake1'], ['A', 'dorito1'], ['B', 'snake1']]);
  assert.equal(c.conflicts.length, 0);
});

test('picks from before still count, and no copy is ever changed', () => {
  const copies = [copy('s1', [point({ 1: [['snake1']] })], { picks: { '0:A:1': 's2' } }), copy('s2', [point({ 1: [['dorito1']] })])];
  const before = JSON.stringify(copies);
  assert.deepEqual(went(combine(copies, field).match.points[0]), ['dorito1']);
  assert.equal(JSON.stringify(copies), before);
});

test('points with only team moments still take each player from one log', () => {
  const old = (beat: number): Point => ({ ...point({}), steps: undefined, clock: undefined, beats: [3, 3, 0], events: [{ id: 'm' + beat, kind: 'move', team: 'A', player: '1', phase: 0, beat: 1, x: 40, y: 105 }, { id: 'o' + beat, kind: 'out', team: 'A', player: '1', phase: 1, beat, x: 40, y: 105 }] });
  const c = combine([copy('s1', [old(1)]), copy('s2', [old(2)])], field);
  assert.deepEqual(c.conflicts.map((k) => [k.chosen, k.options.map((q) => q.text)]), [['s1', ['Out in mid game, moment 1', 'Out in mid game, moment 2']]]);
  assert.equal(c.match.points[0].steps, undefined);
});

test('both: they went to one, then the other, with no made-up times', () => {
  const copies = [copy('s1', [point({ 1: [['home'], ['snake1', 30]] })]), copy('s2', [point({ 1: [['home'], ['can', 38]] }, { at: 0 })])];
  const id = combine(copies, field).conflicts[0].id;
  const after = (pick: string) => combine([{ ...copies[0], picks: { [id]: pick } }, copies[1]], field);
  assert.deepEqual([went(after('s1+s2').match.points[0]), (after('s1+s2').match.points[0] as Own).steps['A:1']], [['home', 'snake1', 'can'], [null, 30_000, null]]);
  assert.deepEqual(went(after('s2+s1').match.points[0]), ['home', 'can', 'snake1']);
  assert.equal(after('s1+s2').match.points[0].open, undefined);
  const off = [copy('s1', [point({ 1: [['snake1'], ['snake2', 40]] })]), copy('s2', [point({ 1: [['dorito1']] })])];
  const first = combine(off, field).conflicts[0].id;
  assert.deepEqual(went(combine([{ ...off[0], picks: { [first]: 's2+s1' } }, off[1]], field).match.points[0]), ['dorito1', 'snake1', 'snake2']);
});

test('left open on purpose: settled, and still out of the game', () => {
  const copies = [copy('s1', [point({ 1: [['snake1']] })]), copy('s2', [point({ 1: [['dorito1']] })])];
  const c = combine([{ ...copies[0], picks: { [combine(copies, field).conflicts[0].id]: '?' } }, copies[1]], field);
  assert.deepEqual([went(c.match.points[0]), c.match.points[0].open, c.conflicts[0].settled], [[], { 'A:1': { spot: true } }, true]);
});

test('two disagreements about one player are settled one at a time', () => {
  const copies = [copy('s1', [point({ 1: [['snake1'], ['snake2', 40]] })]), copy('s2', [point({ 1: [['dorito1'], ['dorito2', 41]] })])];
  const [a, b] = combine(copies, field).conflicts;
  const c = combine([{ ...copies[0], picks: { [a.id]: 's1', [b.id]: 's2' } }, copies[1]], field);
  assert.deepEqual([went(c.match.points[0]), c.conflicts.every((k) => k.settled)], [['snake1', 'dorito2'], true]);
});

// ---- Whole logs ----
const NAMES = Object.keys(SPOT) as Name[];
/** Twelve points, each from the same scout: who broke where, as `see` says it. */
const game = (name: string, see: (at: Name) => Name, sides = false) => copy(name, Array.from({ length: 12 }, (_, i) => {
  const p = point({ 1: [[see(NAMES[i % 6])]], 2: [[see(NAMES[(i + 2) % 6])]] }, { at: i * 300 });
  return sides && i % 2 ? { ...p, sideA: 'right' as const, events: p.events.map((e) => ({ ...e, x: 150 - e.x, path: undefined })) } : p;
}));
const mix = (at: Name): Name => (at === 'snake1' ? 'dorito1' : at === 'dorito1' ? 'snake1' : at);

test('a scout who mixes up two bunkers is found, on either end, and one fix settles them all', () => {
  const copies = [game('s1', (x) => x, true), game('s2', (x) => x, true), game('s3', mix, true)];
  const c = combine(copies, field);
  assert.deepEqual(c.logs.map((l) => [l.agree, l.of, l.mixed && [...l.mixed.ids].sort()]), [[24, 24, undefined], [24, 24, undefined], [16, 24, ['dorito1', 'snake1']]]);
  const fixed = combine([{ ...copies[0], fixes: { s3: { swap: [['dorito1', 'snake1']] } } }, ...copies.slice(1)], field);
  assert.deepEqual(fixed.logs.map((l) => [l.agree, l.mixed]), [[24, undefined], [24, undefined], [24, undefined]]);
  const kept = combine([{ ...copies[0], fixes: { s3: { keep: ['dorito1|snake1'] } } }, ...copies.slice(1)], field);
  assert.equal(kept.logs[2].mixed, undefined);
});

test('with just two logs, neither is blamed', () => {
  const c = combine([game('s1', (x) => x), game('s2', mix)], field);
  assert.ok(c.logs.every((l) => !l.mixed));
  assert.equal(c.conflicts.length, 8);
});

test('a log that’s left out counts for nothing, and still shows how often it agrees', () => {
  const copies = [game('s1', (x) => x), game('s2', () => 'can')];
  const c = combine([{ ...copies[0], fixes: { s2: { off: true } } }, copies[1]], field);
  assert.equal(c.conflicts.length, 0);
  assert.deepEqual(c.logs.map((l) => [l.off, l.agree, l.of]), [[false, 0, 0], [true, 4, 24]]);
  assert.equal(c.match.points.length, 12);
});

test('two copies of the same log make the same game', () => {
  const p = point({ 1: [['snake1', undefined, { way: 'L' }], ['snake2', 20], { out: 1, t: 40, by: '6' }], 2: [{ out: 1, t: 20, unknown: true }], 6: [['home'], { shoot: 'R', t: 30 }] });
  const c = combine([copy('s1', [p]), copy('s2', [structuredClone(p)])], field);
  const flat = (q: Point) => [...q.events].map(({ id: _, ...e }) => JSON.stringify(Object.entries(e).filter(([, v]) => v !== undefined).sort())).sort();
  assert.deepEqual(flat(c.match.points[0]), flat(p));
  assert.deepEqual([c.match.points[0].steps, c.conflicts.length], [p.steps, 0]);
});

test('a pick counts on another scout’s device, where their own copy comes first', () => {
  const [a, b] = [copy('s1', [point({ 1: [['snake1']] })]), copy('s2', [point({ 1: [['dorito1']] })])];
  const id = combine([a, b], field).conflicts[0].id;
  const c = combine([b, { ...a, picks: { [id]: 's1' } }].map((m, i) => ({ ...m, createdAt: i })), field);
  assert.deepEqual([went(c.match.points[0]), c.conflicts.filter((k) => !k.settled).length], [['snake1'], 0]);
});

test('and on a device that has the two teams the other way round', () => {
  const ann = copy('s1', [point({ 6: [['snake1']] })], { teamA: 'y', teamB: 'x' });
  ann.points[0] = { ...ann.points[0], sideA: 'right', winner: 'B', lineupA: ['6'], lineupB: ['1', '2', '3', '4', '5'], steps: { 'A:6': [null] }, events: ann.points[0].events.map((e) => ({ ...e, team: 'A' })) };
  const bo = copy('s2', [point({ 6: [['dorito1']] })]);
  const id = combine([ann, bo], field).conflicts[0].id;
  const c = combine([{ ...ann, picks: { [id]: 's1' }, imported: true }, bo], field);
  assert.deepEqual([went(c.match.points[0], '6'), c.conflicts.filter((k) => !k.settled).length], [['snake1'], 0]);
});

test('every penalty counts when only another scout logged them', () => {
  const p = point({ 1: [['snake1']] });
  p.events.push(...[1, 2].map((i) => ({ id: 'pen' + i, kind: 'penalty', team: 'A', player: '1', phase: 1, beat: 1, x: 40, y: 105 }) as TrackEvent));
  const c = combine([copy('s1', [point({ 1: [['snake1'], ['snake2', 20]] })]), copy('s2', [p])], field);
  assert.equal(c.match.points[0].events.filter((e) => e.kind === 'penalty').length, 2);
});

test('a log left out on one device is left out on another', () => {
  const [a, b] = [copy('s1', [point({ 1: [['snake1']] })], { fixes: { s2: { off: true } } }), copy('s2', [point({ 1: [['dorito1']] })])];
  const c = combine([{ ...a, imported: true }, b], field);
  assert.deepEqual([went(c.match.points[0]), c.conflicts.length], [['snake1'], 0]);
  // The newest word on that device wins.
  assert.equal(combine([{ ...a, imported: true }, { ...b, fixes: { s2: { off: false } } }], field).conflicts.length, 1);
});

test('a scout sending their log again doesn’t lose what was settled on it', () => {
  const [a, b] = [copy('s1', [point({ 1: [['snake1']] })]), copy('s2', [point({ 1: [['dorito1']] })])];
  const id = combine([a, b], field).conflicts[0].id;
  const again = keepAnswers({ ...a, picks: { [id]: 's2' }, fixes: { s2: { keep: ['x|y'] } } }, { ...a, updatedAt: 9, fixes: { s2: { keep: [], off: true }, s1: { off: false } } });
  assert.deepEqual([again.updatedAt, again.picks, again.fixes], [9, { [id]: 's2' }, { s2: { keep: ['x|y'], off: true }, s1: { off: false } }]);
  assert.equal('picks' in keepAnswers(b, b), false);
});

test('damaged answers in a file are left out, and the log still counts', () => {
  const [a, b] = [copy('s1', [point({ 1: [['snake1']] })]), copy('s2', [point({ 1: [['dorito1']] })])];
  const sent = (more: object) => cleanMatch(JSON.parse(JSON.stringify({ ...a, ...more })))!;
  for (const fixes of [5, null, { s1: null }, { s1: { swap: 'x' } }, { s1: { swap: [5, ['a']], keep: 3, off: 'no' } }]) assert.equal(combine([sent({ fixes, picks: { x: 5 } }), b], field).conflicts.length, 1);
  const fine = { fixes: { s2: { off: true, swap: [['a', 'b']], keep: ['a|c'] } }, picks: { x: 's1' } };
  assert.deepEqual([sent(fine).fixes, sent(fine).picks], [fine.fixes, fine.picks]);
});

// ---- Who played, who won ----
const five = (ids: string, more: Partial<Point> = {}) => ({ lineupA: ids.split(' '), ...more });
/** Two devices: whose copy is their own differs. */
const bothWays = (a: Match, b: Match) => [combine([a, { ...b, imported: true }], field), combine([{ ...a, imported: true }, b], field)];
const asked = (c: ReturnType<typeof combine>) => c.conflicts.filter((k) => !k.settled).map((k) => k.what);
const setPick = (c: ReturnType<typeof combine>, id: string, side: number) => combine(c.copies.map((m, i) => (i ? m : { ...m, picks: { ...m.picks, [id]: c.conflicts.find((k) => k.id === id)!.options[side].copyIds[0] } })), field);

test('one scout per team: "I don’t know" never beats a name, on either device', () => {
  const [q, r] = ['?1 ?2 ?3 ?4 ?5', '6 7 8 9 10'].map((x) => x.split(' '));
  const ann = copy('ann', [point({ 1: [['snake1']] }, { lineupB: q })]);
  const bo = copy('bo', [point({ 6: [['dorito1']] }, { at: 1, lineupA: q, lineupB: r })]);
  for (const c of bothWays(ann, bo)) {
    const p = c.match.points[0];
    assert.deepEqual([p.lineupA, p.lineupB], [['1', '2', '3', '4', '5'], r]);
    assert.deepEqual([went(p, '1'), went(p, '6')], [['snake1'], ['dorito1']]);
    assert.deepEqual([asked(c), c.unplaced], [[], []]);
  }
});

test('each scout knew some of them: together that’s everyone', () => {
  const c = combine([copy('ann', [point({}, five('1 2 ?1 ?2 ?3'))]), copy('bo', [point({}, { at: 1, ...five('3 4 1 ?1 ?2') })])], field);
  assert.deepEqual(c.match.points[0].lineupA, ['1', '2', '3', '4', '?1']);
  assert.deepEqual(asked(c), []);
});

test('the one player a scout didn’t know is the one left over, and isn’t out twice', () => {
  const c = combine([copy('ann', [point({ 5: [['snake1'], { out: 1, t: 40 }] })]), copy('bo', [point({ '?1': [['snake1'], { out: 1, t: 41 }] }, { at: 1, ...five('1 2 3 4 ?1') })])], field);
  assert.deepEqual(c.match.points[0].events.filter((e) => e.kind === 'out').map((e) => e.player), ['5']);
  assert.deepEqual(asked(c), []);
});

test('a player a scout didn’t know is found by where they broke, only when nobody else could be there', () => {
  const ann = copy('ann', [point({ 4: [['snake1']], 5: [['dorito1']] })]);
  const bo = copy('bo', [point({ '?1': [['dorito1'], ['dorito2', 30]] }, { at: 1, ...five('1 2 3 ?1 ?2') })]);
  assert.deepEqual(went(combine([ann, bo], field).match.points[0], '5'), ['dorito1', 'dorito2']);
  // Ann never saw where 4 went, so it could be either.
  const unsure = combine([copy('ann', [point({ 5: [['dorito1']] })]), bo], field);
  assert.deepEqual(went(unsure.match.points[0], '5'), ['dorito1']);
  assert.deepEqual(unsure.unplaced, [{ pointIndex: 0, team: 'A', name: 'bo', count: 1 }]);
});

test('two scouts who each didn’t know someone aren’t taken to mean the same one', () => {
  const log = (at: number, spot: Name) => [point({ '?1': [[spot]] }, { at, ...five('1 2 3 ?1 ?2') })];
  const c = combine([copy('ann', log(0, 'snake1')), copy('bo', log(1, 'dorito1'))], field);
  assert.deepEqual([went(c.match.points[0], '?1'), asked(c), c.unplaced.length], [['snake1'], [], 1]);
  const same = combine([copy('ann', log(0, 'snake1')), copy('bo', log(1, 'snake1'))], field);
  assert.equal(went(same.match.points[0], '?1').length, 1);
});

test('different players picked: the same question on every device, and nobody’s guess counts until it’s settled', () => {
  const ann = copy('ann', [point({ 5: [['snake1']] })]);
  const bo = copy('bo', [point({ 9: [['snake1'], ['snake2', 30]] }, { at: 1, ...five('1 2 3 4 9') })]);
  for (const c of bothWays(ann, bo)) {
    const [k] = c.conflicts;
    assert.deepEqual([asked(c), k.options.map((x) => x.players)], [['five'], [['5'], ['9']]]);
    assert.deepEqual(c.match.points[0].lineupA, ['1', '2', '3', '4', '?1']);
    // It's one player either way, so both logs are about them.
    assert.deepEqual(went(c.match.points[0], '?1'), ['snake1', 'snake2']);
    const done = setPick(c, k.id, 1);
    assert.deepEqual([asked(done), done.match.points[0].lineupA, went(done.match.points[0], '9')], [[], ['1', '2', '3', '4', '9'], ['snake1', 'snake2']]);
    assert.deepEqual(done.match.points[0].events.filter((e) => e.player === '5'), []);
  }
  const cy = copy('cy', [point({}, { at: 2, ...five('1 2 3 4 9') })]);
  const three = combine([ann, bo, cy], field);
  assert.deepEqual([asked(three), three.match.points[0].lineupA], [[], ['1', '2', '3', '4', '9']], 'more than half wins');
});

test('two winners for one point: the same question on every device, and no point for either until it’s settled', () => {
  const log = (w: Array<'A' | 'B' | 'none'>) => w.map((winner, i) => point({ 1: [['snake1']] }, { at: i * 300, winner }));
  const ann = copy('ann', log(['A', 'A', 'B']));
  const bo = copy('bo', log(['A', 'B', 'B']));
  for (const c of bothWays(ann, bo)) {
    assert.deepEqual(asked(c), ['won']);
    assert.deepEqual(c.match.points.map((p) => [p.winner, !!p.tied]), [['A', false], [undefined, true], ['B', false]]);
    const { team } = computeStats([{ match: c.match, tour: { id: 't', name: '', teams: [], createdAt: 0, updatedAt: 0 } }], { teamId: 'x' });
    assert.deepEqual([team!.won, team!.lost, team!.tied], [1, 1, 1]);
    const k = c.conflicts[0];
    const done = setPick(c, k.id, k.options.findIndex((x) => x.winner === 'B'));
    assert.deepEqual([asked(done), done.match.points.map((p) => p.winner)], [[], ['A', 'B', 'B']]);
  }
  const cy = combine([ann, bo, copy('cy', log(['A', 'B', 'B']))], field);
  assert.deepEqual([asked(cy), cy.match.points[1].winner], [[], 'B'], 'more than half wins');
});

test('who won holds with the two teams the other way round', () => {
  const ann = copy('ann', [point({ 1: [['snake1']] })]);
  const p = point({}, { at: 1, winner: 'A' });
  const bo = copy('bo', [{ ...p, sideA: 'right', lineupA: p.lineupB, lineupB: p.lineupA }], { teamA: 'y', teamB: 'x' });
  const c = combine([ann, bo], field);
  assert.deepEqual(asked(c), ['won']);
  const done = setPick(c, c.conflicts[0].id, 1);
  assert.equal(combine([{ ...bo, picks: undefined }, { ...done.copies[0], imported: true }], field).match.points[0].winner, 'A');
});

test('the same out, when only one scout had Set their breakout, isn’t a disagreement', () => {
  const out = (phase: 0 | 1, t: number) => ({ out: phase, t }) as const;
  assert.deepEqual(asked(point1({ 1: [['snake1'], out(1, 20)] }, { 1: [out(0, 21)] })), []);
  assert.equal(point1({ 1: [out(0, 21)] }, { 1: [['snake1'], out(1, 20)] }).match.points[0].events.find((e) => e.kind === 'out')!.phase, 1);
  // Both saw the breakout, and say different things: that's a real one. So is a quick out against a later one.
  assert.deepEqual(asked(point1({ 1: [['snake1'], out(1, 20)] }, { 1: [['snake1'], out(0, 21)] })), ['when']);
  assert.deepEqual(asked(point1({ 1: [['snake1'], out(1, 20)] }, { 1: [out(0, 3)] })), ['when']);
});

test('nobody is asked who plays a point that hasn’t started', () => {
  const next = (ids: string) => point({}, { at: null, ...five(ids), started: false, done: false, winner: undefined });
  const c = combine([copy('ann', [point({}), next('1 2 3 4 5')]), copy('bo', [point({}, { at: 1 }), next('1 2 3 4 9')])], field);
  assert.deepEqual([c.match.points.length, asked(c)], [2, []]);
  // One started it, and the other only has the players from last time.
  const on = combine([copy('ann', [point({}), point({}, { at: 300 })]), copy('bo', [point({}, { at: 1 }), next('1 2 3 4 9')])], field);
  assert.deepEqual([asked(on), on.match.points[1].lineupA], [[], ['1', '2', '3', '4', '5']]);
});

test('the point waiting after the last result isn’t one of the game’s points yet', () => {
  const next = () => point({}, { at: null, started: false, done: false, winner: undefined });
  const count = (...points: Point[][]) => begun(combine(points.map((l, i) => copy('s' + i, l)), field).match.points).length;
  assert.equal(count([point({}), next()], [point({}, { at: 1 }), next()]), 1);
  assert.equal(count([point({}), point({}, { at: 300, done: false, winner: undefined })], [point({}, { at: 1 }), next()]), 2, 'one scout has started it');
  assert.equal(count([next()], [next()]), 0);
});

// ---- Little things that get counted ----
const TOP = { top: true } as const;
/** Where each "over the top" is counted, in every order of the scouts. */
const tops = (...logs: Log[]) => {
  const orders = logs.length < 3 ? [logs, [...logs].reverse()] : logs.map((_, i) => [...logs.slice(i), ...logs.slice(0, i)]);
  const got = orders.map((l) => point1(...l).match.points[0].events.filter((e) => e.fact === 'top').map((e) => (e.spotUnknown ? '?' : field.name(e.x, e.y))).sort());
  for (const g of got) assert.deepEqual(g, got[0], 'the same whoever leads');
  return got[0];
};

test('a call made where the scouts disagree gets no bunker', () => {
  assert.deepEqual(tops({ 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['dorito2', 20]] }), ['?']);
  assert.deepEqual(tops({ 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['dorito2', 20]] }, { 1: [['can'], ['dorito2', 21]] }), ['?'], 'outvoted');
  assert.deepEqual(tops({ 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['dorito2', 20], TOP] }), ['?'], 'one call, two places');
});

test('calls in different steps all count, and one call heard by two scouts counts once', () => {
  assert.deepEqual(tops({ 1: [['can'], TOP, ['snake2', 20]] }, { 1: [['can'], ['snake2', 21], TOP] }), ['can', 'snake2']);
  assert.deepEqual(tops({ 1: [['can'], TOP] }, { 1: [['can'], TOP, TOP, TOP, TOP] }), ['can', 'can', 'can', 'can']);
  assert.deepEqual(tops({ 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['snake2', 22], TOP] }), ['snake2']);
  assert.deepEqual(tops({ 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['snake2', 20], TOP] }, { 1: [['can'], ['snake2', 22], TOP, TOP] }), ['snake2', 'snake2']);
  assert.deepEqual(tops({ 1: [{ top: true, phase: 1 }] }, { 1: [['can'], ['snake2', 22], TOP] }), ['snake2'], 'one never saw where');
});

// ---- Shots from the first bunker, after the break ----
const shots = (p: Point) => p.events.flatMap((e) => (e.shot ? [`${e.shot.way} from ${field.name(e.x, e.y)}, ${e.phase ? 'later' : 'on the break'}`] : []));

test('a shot from the first bunker counts when only the other scout logged it, and not as one off the break', () => {
  const p = point1({ 1: [['snake1'], ['snake2', 40]] }, { 1: [['snake1'], { shoot: 'R', t: 12 }, ['snake2', 41]] }).match.points[0] as Own;
  assert.deepEqual([went(p), p.steps['A:1']], [['snake1', 'snake2'], [null, 40_000]]);
  assert.deepEqual(shots(p), ['R from snake1, later']);
  const seen = (phase: 0 | 1) => computeStats([{ match: copy('c', [p]) }], { phase }).heat.shootingFrom.length;
  assert.deepEqual([seen(0), seen(1)], [0, 1]);
});

test('so does one from a scout who only looked up once they were there', () => {
  const p = point1({ 1: [['snake1'], ['snake2', 40]] }, { 1: [{ missed: true }, ['snake1', 15, { way: 'L' }]] }).match.points[0];
  assert.deepEqual([went(p), shots(p)], [['snake1', 'snake2'], ['L from snake1, later']]);
});

test('the same shot from the first bunker, seen by two scouts, is one shot', () => {
  assert.deepEqual(shots(point1({ 1: [['snake1', undefined, { way: 'R' }]] }, { 1: [['snake1'], { shoot: 'R', t: 12 }] }).match.points[0]), ['R from snake1, on the break']);
  assert.deepEqual(shots(point1({ 1: [['snake1']] }, { 1: [['snake1'], { shoot: 'R', t: 12 }] }, { 1: [['snake1'], { shoot: 'R', t: 14 }] }).match.points[0]), ['R from snake1, later']);
});

test('nobody who’s out on the break shoots after it, whoever says so', () => {
  const out: Log = { 1: [['snake1'], { out: 0 }] };
  const c = point1(out, out, { 1: [['snake1'], { shoot: 'R', t: 12 }] });
  assert.deepEqual([c.conflicts.length, shots(c.match.points[0])], [0, []]);
});

test('an out after shooting from the first bunker comes after the break, where they were', () => {
  for (const same of [undefined, true] as const) {
    const p = point1({ 1: [['snake1']] }, { 1: [['snake1'], { shoot: 'R', t: 12 }, { out: 1, t: 30, same }] }).match.points[0];
    const out = p.events.find((e) => e.kind === 'out')!;
    assert.deepEqual([shots(p), out.phase, out.beat, field.name(out.x, out.y), out.spotUnknown], [['R from snake1, later'], 1, 2, 'snake1', undefined]);
  }
});

test('a call made at the first bunker isn’t taken for the same call at the next one', () => {
  const p = point1({ 1: [['snake1'], ['snake2', 40], { top: true }] }, { 1: [['snake1'], { shoot: 'R', t: 12 }, { top: true }] }).match.points[0];
  assert.deepEqual(p.events.filter((e) => e.fact).map((e) => field.name(e.x, e.y)).sort(), ['snake1', 'snake2']);
});

test('someone both scouts saw hit on the way isn’t shown as getting there', () => {
  const hit: Log = { 1: [['snake1'], { out: 0, unknown: true }] };
  const b = o.brokeTo(point1(hit, hit).match.points[0], w1)!;
  assert.deepEqual([field.name(b.run.x, b.run.y), b.short], ['snake1', true]);
});

test('a point nobody can tell is one or two is asked about, and the answer counts on any device', () => {
  const pts = (starts: number[], winners: string) => starts.map((at, i) => point({}, { at, winner: winners[i] as 'A' | 'B' }));
  const [x, y] = [copy('Al', pts([0, 200, 600, 800], 'ABAA')), copy('Bo', pts([0, 200, 400, 800], 'ABAA'))];
  const c = combine([x, y], field);
  assert.equal(c.match.points.length, 5, 'both count until someone says');
  const [ask] = c.conflicts;
  assert.deepEqual([ask.what, ask.pointIndex, ask.settled, ask.options.map((q) => q.text), ask.options[0].names.sort()], ['same', 3, false, ['One point', 'Two points'], ['Al', 'Bo']]);
  const pick = (id: string) => combine([{ ...x, picks: { [ask.id]: id } }, y], field);
  assert.deepEqual([pick('one').match.points.length, pick('two').match.points.length], [4, 5]);
  assert.deepEqual([pick('one').conflicts.map((k) => [k.what, k.settled])], [[['same', true]]]);
  // On Bo's device, where the answer came with Al's log.
  assert.equal(combine([y, { ...x, imported: true, picks: { [ask.id]: 'one' } }], field).match.points.length, 4);
});

test('a point tapped in late counts once, and its late times don’t split what both saw', () => {
  const log: Log = { 1: [['snake1'], ['snake2', 40]] };
  const x = copy('Al', [0, 200, 400, 600].map((at) => point(log, { at })));
  const y = copy('Bo', [0, 200, 530, 600].map((at) => point(log, { at })));
  const c = combine([x, y], field);
  assert.deepEqual([c.match.points.length, c.conflicts.length], [4, 0]);
  assert.deepEqual(went(c.match.points[2]), ['snake1', 'snake2']);
});
