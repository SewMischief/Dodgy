import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The app's own files import each other without ".ts" (and JSON plainly); let Node load them the way Vite does.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}
export async function load(u, c, next) { return next(u, u.endsWith('.json') ? { ...c, importAttributes: { type: 'json' } } : c); }`),
);

type Mod = typeof import('./voicePlan.ts');
type V = typeof import('./voice.ts');
let planCalls: Mod['planCalls'];
let callsFrom: V['callsFrom'];
before(async () => {
  ({ planCalls } = await import('./voicePlan.ts'));
  ({ callsFrom } = await import('./voice.ts'));
});

const players = [
  { team: 'A' as const, player: 'a1', number: '7', name: 'Alec Holland', alive: true },
  { team: 'A' as const, player: 'a2', number: '4', name: 'Austin Woodward', alive: true },
  { team: 'B' as const, player: 'b1', number: '12', name: 'Zach Moran', alive: true },
];
const ctx = {
  players,
  places: [
    { name: 'snake', x: 50, y: 10 },
    { name: 'cake', x: 75, y: 60 },
  ],
  teamNames: { A: 'Seattle Uprising', B: 'New Jersey Leverage' },
  us: 'A' as const,
};
const point = () => ({
  id: 'p1',
  sideA: 'left' as const,
  lineupA: ['a1', 'a2'],
  lineupB: ['b1'],
  events: [] as never[],
  beats: [1, 0, 0] as [number, number, number],
  started: true,
});
let n = 0;
const opts = { pname: (_k: string, id: string) => players.find((p) => p.player === id)!.name, teamName: (k: string) => (k === 'A' ? 'Seattle Uprising' : 'New Jersey Leverage'), newId: () => 'e' + n++ };

test('a retelling adds moves and outs at the phase said, and the winner', () => {
  const p = point();
  const plan = planCalls(p, callsFrom('Alec Holland ran to the snake. Mid game, Zach Moran got shot by Austin Woodward. We won the point.', ctx), { phase: 0, beat: 1 }, opts);
  assert.deepEqual(plan.rows.map((r) => r.status), ['add', 'add', 'add']);
  assert.deepEqual(plan.events.map((e) => [e.kind, e.player, e.phase]), [['move', 'a1', 0], ['out', 'b1', 1]]);
  assert.deepEqual(plan.events[1].by, { team: 'A', player: 'a2' });
  assert.equal(plan.winner, 'A');
  assert.deepEqual(plan.beats, [1, 1, 0]);
});

test('never wipes: an out already logged shows as already in, and nothing is added', () => {
  const p = { ...point(), events: [{ id: 'x', phase: 0 as const, beat: 1, kind: 'out' as const, team: 'B' as const, player: 'b1', x: 0, y: 0 }] };
  const plan = planCalls(p as never, callsFrom('Zach Moran is out', ctx), { phase: 0, beat: 1 }, opts);
  assert.equal(plan.rows[0].status, 'already');
  assert.equal(plan.events.length, 0);
});

test('a winner that clashes with the saved one is a change to confirm, not applied alone', () => {
  const p = { ...point(), winner: 'B' as const, done: true };
  const plan = planCalls(p as never, callsFrom('We won the point', ctx), { phase: 0, beat: 1 }, opts);
  assert.equal(plan.rows[0].status, 'fix');
  assert.match(plan.rows[0].label, /^Change: Point to Seattle Uprising · was New Jersey Leverage/);
  assert.equal(plan.winner, 'A');
});

test('a move for someone out by then stays plain text, with no half-added parts', () => {
  const plan = planCalls(point(), callsFrom('Zach Moran is out. Mid game, Zach Moran to the cake.', ctx), { phase: 0, beat: 1 }, opts);
  assert.deepEqual(plan.rows.map((r) => r.status), ['add', 'skip']);
  assert.match(plan.rows[1].why!, /already out/);
  assert.equal(plan.events.length, 1);
  assert.deepEqual(plan.beats, [1, 0, 0]);
});

test('not understood stays plain text', () => {
  const plan = planCalls(point(), callsFrom('Penil de Anjor Eden', ctx), { phase: 0, beat: 1 }, opts);
  assert.equal(plan.rows[0].status, 'skip');
  assert.equal(plan.events.length, 0);
});

test('places are named per half, counted from that half’s start', async () => {
  const { placesFrom } = await import('./voicePlaces.ts');
  const lib = [{ id: 'snake', name: 'Snake beam', shape: 'beam' }, { id: 'cake', name: 'Cake', shape: 'cake' }, { id: 'sb', name: 'Start', shape: 'startbase' }];
  const B = (typeId: string, x: number, name?: string) => ({ id: typeId + x, typeId, x, y: 10, rotation: 0, name });
  const layout = { bunkers: [B('snake', 60), B('snake', 40), B('snake', 90), B('snake', 110), B('snake', 75), B('cake', 75), B('sb', 2), B('cake', 30, 'God')], zones: [] };
  const got = placesFrom(layout as never, lib as never).map((p) => `${p.name}@${p.x}:${p.side}`).sort();
  assert.deepEqual(got, ['cake 50@75:mid', 'cake@75:mid', 'god 1@30:left', 'god@30:left', 'snake 1@110:right', 'snake 1@40:left', 'snake 2@60:left', 'snake 2@90:right', 'snake 50@75:mid']);
});

const logged = () => ({
  ...point(),
  events: [
    { id: 'm1', phase: 0 as const, beat: 1, kind: 'move' as const, team: 'A' as const, player: 'a1', x: 47, y: 10, path: [5, 10, 47, 10] },
    { id: 'o1', phase: 1 as const, beat: 1, kind: 'out' as const, team: 'B' as const, player: 'b1', x: 100, y: 50, by: { team: 'A' as const, player: 'a1' } },
    { id: 'p1', phase: 1 as const, beat: 1, kind: 'penalty' as const, team: 'A' as const, player: 'a2', x: 30, y: 50 },
  ],
});
const plan2 = (said: string) => planCalls(logged() as never, callsFrom(said, ctx), { phase: 0, beat: 1 }, { ...opts, general: true, placeName: (x: number) => (x === 47 ? 'snake' : undefined) });

test('spoken corrections become changes to confirm: back in, no penalty, who shot, where they went', () => {
  const a = plan2('Zach Moran wasn’t out.');
  assert.equal(a.rows[0].status, 'fix');
  assert.deepEqual(a.removes, ['o1']);
  assert.match(a.rows[0].label, /back in \(takes back the out at Mid game 1\)/);

  const b = plan2('No penalty on Austin Woodward.');
  assert.equal(b.rows[0].status, 'fix');
  assert.deepEqual(b.removes, ['p1']);

  const c = plan2('Zach Moran was shot by Austin Woodward.');
  assert.equal(c.rows[0].status, 'fix');
  assert.deepEqual(c.patches, [{ id: 'o1', patch: { by: { team: 'A', player: 'a2' }, cause: 'Shot' } }]);

  const d = plan2('Actually Alec Holland went to the cake, not the snake.');
  assert.equal(d.rows[0].status, 'fix');
  assert.equal(d.patches[0].id, 'm1');
  assert.match(d.rows[0].label, /Alec Holland to cake, not snake/);
  assert.equal(d.events.length, 0, 'a fix changes the saved move, never adds a second one');
});

test('fixing a breakout move with no route keeps it routeless (no made-up start)', () => {
  const pt = logged();
  delete (pt.events[0] as { path?: number[] }).path;
  const d = planCalls(pt as never, callsFrom('Actually Alec Holland went to the cake, not the snake.', ctx), { phase: 0, beat: 1 }, { ...opts, general: true });
  assert.equal(d.rows[0].status, 'fix');
  assert.equal('path' in d.patches[0].patch, false);
});

test('general notes: plain words are the note; the same shooter again is already in', () => {
  const g = plan2('They were slow off the break and loud on the snake side.');
  assert.ok(g.rows.length && g.rows.every((r) => r.status === 'note'));
  assert.equal(plan2('Zach Moran was shot by Alec Holland').rows[0].status, 'already');
});

test('"point 3" names the point, and its 3 is never player number 3', async () => {
  const { parseVoice } = await import('./voice.ts');
  const c = parseVoice('Point 3, Alec Holland was not out', { ...ctx, players: [...ctx.players, { team: 'B', player: 'b3', number: '3', name: 'Somebody Else', alive: true }] });
  assert.equal(c.point, 3);
  assert.deepEqual(c.cmds.map((x) => x.kind), ['notOut']);
});

test('"shot by" credits only the out said right before it, never an earlier one', () => {
  const p = { id: 'p', sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], beats: [1, 0, 0], started: true, done: false, events: [] } as never;
  const run = (t: string) => planCalls(p, callsFrom(t, ctx), { phase: 0, beat: 1 }, { pname: (_k, id) => id, teamName: (k) => k });
  const ok = run('Holland out. Shot by Moran.');
  assert.equal(ok.events[0].by?.player, 'b1');
  assert.equal(ok.rows[1].needs, 0);
  const lost = run('Holland out. Happy Gucci out. Shot by Moran.');
  assert.equal(lost.events[0].by, undefined);
  assert.equal(lost.rows[2].status, 'skip');
});

test('a nearly heard name says so on its row', () => {
  const p = { id: 'p', sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], beats: [1, 0, 0], started: true, done: false, events: [] } as never;
  const r = planCalls(p, callsFrom('Woodworth out. Holland out.', ctx), { phase: 0, beat: 1 }, { pname: (_k, id) => id, teamName: (k) => k });
  assert.deepEqual(r.rows.map((x) => x.near), [['woodworth'], undefined]);
});

test('an out by someone we don’t know never adds its shooter to the out before it', () => {
  const p = { id: 'p', sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], beats: [1, 0, 0], started: true, done: false, events: [] } as never;
  const run = (t: string) => planCalls(p, callsFrom(t, ctx), { phase: 0, beat: 1 }, { pname: (_k, id) => id, teamName: (k) => k });
  const r = run('Holland out. Goofball got shot by Moran.');
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].by, undefined);
  assert.equal(r.rows[1].why, 'Who is out?');
  for (const t of ['And he got shot by Moran.', 'Great shot by Moran.', 'He was shot by Moran.']) assert.equal(run('Holland out. ' + t).events[0].by?.player, 'b1', t);
});
