// A talk's lines each land on the point they're about: "Point 1, Holland out" said during point 3 is never point 3's.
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

type Row = { status: string; label: string; why?: string; maybe?: string; needs?: number };
/** Three points played and a fourth not started. The talk is made in point 3, with nobody picked, unless it says otherwise. */
let talk: (text: string, o?: { about?: string; who?: string; at?: { phase: 0 | 1 | 2; beat: number }; general?: boolean }) => { rows: Row[]; got: Record<string, string>; starts: Record<string, string> };
/** Saved in a game whose first point was a no point, on time, and whose second A won: each point's ends, winner, and how it ended. */
let saved: (text: string) => string[];
before(async () => {
  const { planTalk, withTalk } = await import('./voicePlan.ts');
  const { splitCalls } = await import('./voice.ts');
  const P = (team: 'A' | 'B', player: string, number: string, name: string) => ({ team, player, number, name, alive: true, side: team === 'A' ? ('left' as const) : ('right' as const) });
  const players = [P('A', 'holland', '7', 'Alec Holland'), P('A', 'howe', '12', 'Shane Howe'), P('B', 'moran', '99', 'Zach Moran')];
  const places = [{ name: 'snake 1', base: 'snake', side: 'left' as const, x: 30, y: 100 }, { name: 'snake 1', base: 'snake', side: 'right' as const, x: 120, y: 100 }];
  const point = (id: string, more = {}) => ({ id, sideA: 'left', lineupA: ['holland', 'howe'], lineupB: ['moran'], beats: [2, 0, 0], started: true, done: true, events: [], ...more });
  const points = [point('p1'), point('p2'), point('p3', { done: false }), point('p4', { started: undefined, done: undefined })] as never[];
  const opts = { pname: (_k: string, id: string) => id, teamName: (k: string) => k };
  const said = { players, places, teamNames: { A: 'Uprising', B: 'Heat' }, us: 'A' as const };
  saved = (text) => {
    const game = [point('p1', { winner: 'none', cause: 'Time' }), point('p2', { winner: 'A', cause: 'Buzzer' }), point('p3', { done: false, sideA: 'right' })] as never[];
    const { parts } = planTalk(splitCalls(text, said), game, { ...opts, general: true, ctx: () => said });
    return withTalk({ points: game } as never, parts, {}).points.map((p) => [p.sideA, p.winner ?? '-', p.cause ?? '-'].join(' '));
  };
  talk = (text, o = {}) => {
    const about = 'about' in o ? o.about : 'p3';
    const ctx = said;
    let n = 0;
    const { rows, parts } = planTalk(splitCalls(text, ctx), points, {
      about,
      at: o.at,
      general: o.general ?? about === undefined,
      ctx: (_p: unknown, own: boolean) => ({ ...ctx, who: own ? players.find((p) => p.player === o.who) : undefined }),
      ...opts,
      newId: () => 'e' + n++,
    });
    const each = (f: (e: { kind: string; player: string; phase: number; beat: number }) => string) => Object.fromEntries(parts.map((p) => [p.pid, (p.plan.events as never[]).map(f).join(', ')]));
    return { rows, got: each((e) => `${e.player} ${e.kind}`), starts: each((e) => `${e.phase}:${e.beat}`) };
  };
});

test('a line that names another point is about that point', () => {
  const t = talk('Point 1, Holland out.', { at: { phase: 1, beat: 4 } });
  assert.deepEqual(t.got, { p1: 'holland out' });
  assert.deepEqual(t.rows.map((r) => r.label), ['Point 1 · holland out']);
  // Told after the fact, so it starts at the break, not at the moment on screen.
  assert.deepEqual(t.starts, { p1: '0:1' });
  assert.deepEqual(talk('Holland out.', { at: { phase: 0, beat: 2 } }).starts, { p3: '0:2' });
  // Every call in that sentence is.
  assert.deepEqual(talk('Point 1, Holland out, Howe to snake 1.').got, { p1: 'holland out, howe move' });
  assert.deepEqual(talk('In point two Holland got shot and Howe went to snake 1. Point 1, Moran out.').got, { p1: 'moran out', p2: 'holland out, howe move' });
  // The one it's made in needs no label.
  assert.deepEqual(talk('Point 3, Holland out.').rows.map((r) => r.label), ['holland out']);
});

test('no such point, or one that hasn’t started: nothing is saved', () => {
  assert.deepEqual(talk('Point 9, Holland out.'), { rows: [{ status: 'skip', label: 'Point 9, Holland out.', why: 'There’s no point 9' }], got: {}, starts: {} });
  assert.deepEqual(talk('Point 4, Holland out.').rows.map((r) => r.why), ['Point 4 hasn’t started']);
});

test('after another point, a line that names none is offered but off', () => {
  const t = talk('Point 1, Holland out. Howe to snake 1.');
  assert.deepEqual(t.got, { p1: 'holland out', p3: 'howe move' });
  assert.deepEqual(t.rows.map((r) => r.maybe), [undefined, 'only if it’s about this point, not point 1']);
  // Until this one is named.
  assert.deepEqual(talk('Point 1, Holland out. This point, Howe to snake 1.').rows.map((r) => r.maybe), [undefined, undefined]);
  assert.deepEqual(talk('Point 1, Holland out. Point 3, Howe to snake 1. Moran out.').rows.map((r) => r.maybe), [undefined, undefined, undefined]);
});

test('the picked player is only in the point on screen', () => {
  assert.deepEqual(talk('Out.', { who: 'holland' }).got, { p3: 'holland out' });
  assert.deepEqual(talk('Point 1, out.', { who: 'holland' }).rows.map((r) => r.why), ['Who is out?']);
});

test('before the point starts, only notes: nobody has done anything in it yet', () => {
  const t = talk('Holland out. Howe to snake 1.', { about: 'p4', general: true });
  assert.deepEqual([t.rows.map((r) => r.status), t.got], [['note', 'note'], {}]);
  assert.deepEqual(talk('Point 2, Holland out.', { about: 'p4', general: true }).got, { p2: 'holland out' });
});

test('notes on the whole game save calls only in the points they name', () => {
  const t = talk('Holland out. Point 2, Howe out. Point 2, shot by Moran. Good game.', { about: undefined });
  assert.deepEqual(t.rows.map((r) => r.status), ['note', 'add', 'add', 'note']);
  assert.deepEqual([t.got, t.rows[2].needs], [{ p2: 'howe out' }, 1]);
});

test('a note that changes who won switches the ends after it, as a change by hand does', () => {
  assert.deepEqual(saved('Point 2, Holland out.'), ['left none Time', 'left A Buzzer', 'right - -'], 'nothing about who won');
  assert.deepEqual(saved('Point 1, we won the point.'), ['left A -', 'right A Buzzer', 'left - -'], 'a no point ran out of time, a win didn’t');
  assert.deepEqual(saved('Point 2, Heat won the point.'), ['left none Time', 'left B -', 'right - -'], 'someone else won: same ends');
  assert.deepEqual(saved('Point 2, we won the point.'), ['left none Time', 'left A Buzzer', 'right - -'], 'no change');
  assert.deepEqual(saved('Point 1, we lost the point. Point 2, we lost the point.'), ['left B -', 'right B -', 'left - -'], 'both');
  assert.deepEqual(saved('Point 3, we won the point.'), ['left none Time', 'left A Buzzer', 'right - -'], 'still going: a tap ends it');
});
