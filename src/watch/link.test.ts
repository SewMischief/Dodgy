import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packEvent, unpackEvent, watchEvent, watchUrl } from './link.ts';
import type { Tournament } from '../track/types';

const roster = (n: number, team: string) => Array.from({ length: n }, (_, i) => ({ id: `${team}${i}`, number: String(i + 1), name: `First "Nick${i}" Last${i}`, notes: 'PRIVATE note', photo: 'data:image/png;base64,SECRET' }));
const names = ['Seattle Uprising', 'Atlanta Jungle Cats', 'NY Xtreme', 'Houston Heat', 'Edmonton Impact', 'Tampa Bay Damage'];
const tour: Tournament = {
  id: 'wc26', name: 'World Cup 2026', event: 'World Cup 2026', createdAt: 1, updatedAt: 1,
  teams: Array.from({ length: 24 }, (_, i) => ({ id: 't' + i, name: names[i % 6] + ' ' + i, ours: i === 0, players: roster(14, 't' + i) })),
  games: Array.from({ length: 57 }, (_, i) => ({ round: 'Bracket ' + 'ABCDEF'[i % 6], a: 't' + (i % 24), b: 't' + ((i + 5) % 24), sa: 0, sb: 0, upcoming: true, day: 'Thu', time: '9:' + String(i % 60).padStart(2, '0') + ' AM', field: 'Field ' + (i % 3) })),
};

test('a one-game link carries only those two teams, and only public player info', async () => {
  const e = watchEvent(tour, { game: 3 });
  assert.equal(e.t.length, 2);
  assert.equal(e.g.length, 1);
  assert.deepEqual(e.g[0].slice(0, 3), [3, 0, 1]);
  assert.deepEqual(e.t[0][1][0], ['1', 'Nick0']);
  const text = JSON.stringify(e);
  assert.ok(!text.includes('PRIVATE') && !text.includes('SECRET'), 'no notes or photos');
});

test('it packs and unpacks the same, and the sizes fit a QR code', async () => {
  const one = await packEvent(watchEvent(tour, { game: 3 }));
  const sched = await packEvent(watchEvent(tour, 'schedule'));
  const full = await packEvent(watchEvent(tour, 'full'));
  console.log(`  sizes: one game ${one.length}, schedule ${sched.length}, full ${full.length}`);
  assert.ok(one.length < 1000, 'one game fits an easy QR code');
  assert.ok(sched.length < 1500, 'the schedule fits a QR code');
  assert.deepEqual(await unpackEvent('#' + full), watchEvent(tour, 'full'));
  assert.equal(watchUrl('https://sewmischief.github.io/Dodgy/', one), 'https://sewmischief.github.io/Dodgy/watch.html#' + one);
});

test('anything that isn’t a watcher link is turned away', async () => {
  assert.equal(await unpackEvent('#hello'), null);
  assert.equal(await unpackEvent('#w=AAAAAAAAAAAA'), null);
  const bad = await packEvent({ ...watchEvent(tour, { game: 1 }), g: [[0, 9, 9, '', '', '', '']] });
  assert.equal(await unpackEvent(bad), null);
});
