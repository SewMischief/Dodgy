import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimedAt, loadGames, MAX_GAMES, playerName, PointLog, saveGames, sumUp, type GameLog, type Seen } from './matchlog.ts';

const at = (id: number, x: number, y: number, bunker = -1, settled = false, out = false): Seen => ({ id, side: id, x, y, bunker, settled, out });

test('a run, two bunkers, and the bump between them', () => {
  const l = new PointLog();
  for (let i = 0; i <= 100; i++) {
    const t = i / 5;
    // Runs 3 s, sits at bunker 4 until 10 s (stepping out for a moment at 6), runs 2 s, then sits at bunker 7
    const p = t < 3 ? at(0, 4 + t * 10, 60) : t < 10 ? at(0, 34, 60, 4, t < 6 || t > 6.5) : t < 12 ? at(0, 34 + (t - 10) * 10, 60) : at(0, 54, 60, 7, true);
    l.see(t, [p]);
  }
  const pt = l.end(20, 0);
  assert.deepEqual(pt.players[0].stays.map((s) => [s.b, s.t]), [[4, 3], [7, 12]]);
  assert.ok(Math.abs(pt.players[0].stays[0].s - 7) < 0.3 && Math.abs(pt.players[0].stays[1].s - 8) < 0.3);
  const s = sumUp([pt], 0);
  assert.equal(s.bumps, 1);
  assert.deepEqual(s.breaks, [{ b: 4, n: 1, t: 3 }]);
  assert.ok(pt.players[0].path.length < 80, 'standing still adds nothing to the path');
});

test('running past a bunker is not using it', () => {
  const l = new PointLog();
  for (let t = 0; t < 5; t += 0.2) l.see(t, [at(0, t * 10, 60, t > 2 && t < 2.7 ? 3 : -1, true)]);
  assert.deepEqual(l.end(5, -1).players[0].stays, []);
});

test('who shot at you, from which bunker, and who got you', () => {
  const l = new PointLog();
  l.see(0, [at(0, 40, 60, 2, true), at(1, 110, 60, 5, true)]);
  const k = l.shot(1, 110, 60, { id: 0, x: 40, y: 60 });
  l.shot(1, 110, 60, { id: 0, x: 40, y: 60 });
  l.hit(3, 0, 1, 111, 61, { x: 41, y: 60 }, k);
  l.see(3.2, [at(0, 90, 20, 2, true, true)]);
  const pt = l.end(4, 1);
  assert.deepEqual(pt.shots, [{ by: 1, from: 5, x: 111, y: 61, at: 0, tx: 41, ty: 60, n: 2, hit: true }]);
  assert.deepEqual(pt.players[0].out, { t: 3, by: 1 });
  assert.equal(pt.players[0].stays[0].s, 3, 'time at the bunker stops with the hit');
  assert.equal(pt.players[0].path.length, 2, 'walking off is not part of the path');
  const two = sumUp([pt, pt], 0);
  assert.equal(two.shots[0].n, 4);
  assert.equal(two.outs, 2);
  // The line drawn is the shot that hit, even when more went somewhere else
  const more = { ...pt, shots: [{ by: 1, from: 5, x: 110, y: 60, at: 0, tx: 5, ty: 60, n: 30 }] };
  assert.deepEqual([sumUp([more, pt], 0).shots[0].tx, sumUp([more, pt], 0).shots[0].n], [41, 32]);
});

test('a hit from a shot nobody was in line for still counts as shot at', () => {
  const l = new PointLog();
  l.see(0, [at(0, 40, 60), at(1, 110, 60, 5, true)]);
  l.hit(1, 0, 1, 110, 60, { x: 41, y: 60 });
  assert.equal(l.end(1, 1).shots[0].n, 1);
});

test('a shot is meant for whoever is closest to its line, and never for someone behind', () => {
  const foes = [{ x: 100, y: 62 }, { x: 100, y: 61 }, { x: 20, y: 60 }];
  assert.equal(aimedAt(50, 60, 0, foes), foes[1]);
  assert.equal(aimedAt(50, 60, Math.PI / 2, foes), null);
});

test('names say who in the game', () => {
  assert.deepEqual([0, 1, 4, 5, 7].map((i) => playerName(i, 5)), ['You', 'Teammate 2', 'Teammate 5', 'Opp 1', 'Opp 3']);
});

test('saved games stay under their own name, and a full list never pushes one out', () => {
  const m = new Map<string, string>();
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const g = (id: string): GameLog => ({ id, at: 1, layout: 'A', size: 1, level: 'D3', score: [1, 0], bunkers: [], points: [] });
  const ten = Array.from({ length: MAX_GAMES }, (_, i) => g('' + i));
  assert.equal(saveGames(ten, s), true);
  assert.equal(saveGames([...ten, g('x')], s), false);
  assert.equal(loadGames(s).length, MAX_GAMES);
  assert.deepEqual([...m.keys()], ['dodgy:fps:stats']);
  assert.equal(saveGames([g('y')], { setItem: () => { throw new Error('full'); } }), false);
  m.set('dodgy:fps:stats', '[null,{"id":"z"}]');
  assert.deepEqual(loadGames(s), []);
});
