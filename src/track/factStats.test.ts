import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}
export async function load(u, c, next) { return next(u, u.endsWith('.json') ? { ...c, importAttributes: { type: 'json' } } : c); }`),
);
const { countFacts } = await import('./factStats.ts');

const P = (id: string, name: string) => ({ id, name, number: '' });
const tour = { id: 't', name: 'T', teams: [{ id: 'up', name: 'Uprising', players: [P('h', 'Holland'), P('w', 'Howe')] }, { id: 'lev', name: 'Leverage', players: [P('m', 'Moran')] }] };
let n = 0;
const said = (fact: string | undefined, team: 'A' | 'B', player: string, x: number, more = {}) => ({ id: 'e' + n++, kind: 'note', phase: 0, beat: 1, team, player, x, y: 20, fact, text: 'x', ...more });
const game = (events: unknown[], more = {}) => ({ tour, match: { id: 'm', key: 'm', teamA: 'up', teamB: 'lev', points: [{ id: 'p', sideA: 'left', lineupA: ['h', 'w'], lineupB: ['m'], beats: [1, 0, 0], started: true, done: true, events, ...more }] } }) as never;
const count = (events: unknown[], f = {}, more = {}) => countFacts([game(events, more)], f, (_c, x) => (x < 75 ? 'dorito 2' : 'snake 1'));

const events = [said('top', 'A', 'h', 30), said('top', 'A', 'h', 30, { phase: 1 }), said('top', 'A', 'w', 120), said('top', 'B', 'm', 120), said('soup', 'B', 'm', 5, { spotUnknown: true }), said(undefined, 'A', 'h', 30)];

test('who does it most, and where, as their own team counts bunkers', () => {
  const { top } = count(events);
  assert.equal(top!.n, 4);
  assert.deepEqual(top!.players, [{ label: 'Holland', value: 2 }, { label: 'Howe', value: 1 }, { label: 'Moran', value: 1 }]);
  assert.deepEqual(top!.places, [{ label: 'Dorito 2', value: 2 }, { label: 'Snake 1', value: 1 }, { label: 'Their snake 1', value: 1 }]);
});

test('a spot nobody knows is never given a bunker, and a plain note counts for nothing', () => {
  const got = count(events);
  assert.deepEqual(got.soup, { n: 1, nowhere: 1, players: [{ label: 'Moran', value: 1 }], teams: [{ label: 'Leverage', value: 1 }], places: [] });
  assert.deepEqual(Object.keys(got).sort(), ['soup', 'top']);
});

test('the filters hold, and a point still going isn’t counted', () => {
  assert.equal(count(events, { teamId: 'up' }).top!.n, 3);
  assert.equal(count(events, { teamId: 'up' }).soup, undefined);
  assert.equal(count(events, { teamId: 'up', playerId: 'h' }).top!.n, 2);
  assert.equal(count(events, { phase: 1 }).top!.n, 1);
  assert.equal(count(events, { side: 'right' }).top!.n, 1);
  assert.equal(count(events, { opponentId: 'up' }).top!.n, 1);
  assert.deepEqual(count(events, {}, { done: false }), {});
});
