import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apartKey, cleanPbl, joinFiles, mergePlayers, mergeTeams, pblDone, pblMatch, samePlayers, sameTeams, type MergeData } from './pbl.ts';
import type { LibraryTeam } from '../library/types';

const note = (id: string, at = 1) => ({ id, text: id, at });

test('a player number keeps only its first 5 digits; the last 4 are never kept', () => {
  assert.equal(cleanPbl('12345-6789', 'player'), '12345');
  assert.equal(cleanPbl('123456789', 'player'), '12345');
  assert.equal(cleanPbl(' #12 34', 'player'), '1234');
  assert.equal(cleanPbl('abc', 'player'), undefined);
  assert.equal(cleanPbl('T-00412', 'team'), '00412');
  assert.ok(pblDone('12345', 'player'));
  assert.ok(!pblDone('1234', 'player'));
});

test('search finds a number from its first digits, and ignores words', () => {
  assert.ok(pblMatch('12345', '123'));
  assert.ok(pblMatch('12345', '12345-6789'));
  assert.ok(!pblMatch('12345', '1'));
  assert.ok(!pblMatch('12345', 'ny 12'));
  assert.ok(!pblMatch(undefined, '123'));
});

const lib = (): LibraryTeam[] => [
  { id: 'A', key: 'ny xtreme', name: 'NY Xtreme', pbl: '77', players: [{ id: 'p1', number: '7', name: 'Nick Last', pbl: '11111' }], updatedAt: 1 },
  { id: 'B', key: 'new york xtreme', name: 'New York Xtreme', pbl: '77', home: 'NYC', coaches: ['Coach C'], players: [{ id: 'p2', number: '7', name: 'Nick Last' }, { id: 'p3', number: '9', name: 'Sam Other', pbl: '22222' }], updatedAt: 1 },
  { id: 'C', key: 'cats', name: 'Cats', players: [{ id: 'p4', number: '3', name: 'N. Last', pbl: '11111' }], former: [{ id: 'p5', number: '4', name: 'Old', pbl: '22222' }], updatedAt: 1 },
];
const data = (): MergeData => ({
  library: lib(),
  tours: [{ id: 't', name: 't', createdAt: 1, updatedAt: 1, teams: [
    { id: 'a', name: 'New York Xtreme', lib: 'B', players: [{ id: 'x', number: '9', name: 'Sam Other', pid: 'p3' }] },
    { id: 'b', name: 'Cats', lib: 'C', players: [{ id: 'y', number: '3', name: 'N. Last', pid: 'p4' }] },
  ] }],
  files: {
    'id:A': { key: 'id:A', plan: 'Press snake', notes: [note('a1')], players: { 'id:p1': { notes: [note('n1')] } }, updatedAt: 1 },
    'id:B': { key: 'id:B', plan: 'Watch the dorito', notes: [note('b1', 2)], players: { 'id:p3': { notes: [note('n3')] } }, updatedAt: 2 },
    'id:C': { key: 'id:C', notes: [], players: { 'id:p4': { notes: [note('n4')] } }, updatedAt: 1 },
  },
});

test('same team numbers are found, but not once said to be apart', () => {
  const l = lib();
  assert.deepEqual(sameTeams(l, l[0]).map((t) => t.id), ['B']);
  assert.deepEqual(sameTeams(l, l[0], [apartKey('B', 'A')]), []);
  assert.deepEqual(sameTeams(l, l[2]), []);
});

test('same player numbers are found across teams, once per pair', () => {
  const l = lib();
  const m = samePlayers(l, l[0]);
  assert.deepEqual(m.map((x) => [x.mine.player.id, x.other.player.id]), [['p1', 'p4']]);
  assert.deepEqual(samePlayers(l, l[1]).map((x) => [x.mine.player.id, x.other.player.id, x.other.former]), [['p3', 'p5', true]]);
  assert.deepEqual(samePlayers(l, l[0], [apartKey('p4', 'p1')]), []);
});

test('merging teams keeps every note, points tournaments at the kept team, and keeps the others as former players', () => {
  const out = mergeTeams(data(), 'A', 'B');
  assert.deepEqual(out.library.map((t) => t.id), ['A', 'C']);
  const a = out.library[0];
  assert.equal(a.name, 'NY Xtreme');
  assert.equal(a.home, 'NYC');
  assert.deepEqual(a.coaches, ['Coach C']);
  assert.deepEqual(a.players.map((p) => p.id), ['p1']);
  assert.deepEqual(a.former?.map((p) => p.id), ['p3']); // Nick Last is already on the roster by name
  assert.equal(out.tours[0].teams[0].lib, 'A');
  assert.deepEqual(out.drop, ['id:B']);
  assert.equal(out.files['id:B'], undefined);
  const f = out.files['id:A'];
  assert.deepEqual(f.notes.map((n) => n.id), ['a1', 'b1']);
  assert.deepEqual(Object.keys(f.players ?? {}).sort(), ['id:p1', 'id:p3']);
  assert.equal(f.plan, 'Press snake\n\nWatch the dorito');
  // Running it again changes nothing more.
  const again = mergeTeams({ library: out.library, tours: out.tours, files: out.files }, 'A', 'B');
  assert.deepEqual(again.library, out.library);
  assert.deepEqual(again.drop, []);
});

test('merging people moves roster spots, tournaments, and notes to the kept ID', () => {
  const d = data();
  const out = mergePlayers(d, 'p1', 'p4');
  assert.equal(out.library[2].players[0].pid, 'p1');
  assert.equal(out.tours[0].teams[1].players[0].pid, 'p1');
  assert.equal(out.files['id:C'].players?.['id:p4'], undefined);
  assert.deepEqual(out.files['id:C'].players?.['id:p1'].notes.map((n) => n.id), ['n4']);
  assert.equal(out.files['id:A'], d.files['id:A']); // untouched files stay the same object
});

test('merging two people on one team leaves one spot', () => {
  const d = data();
  d.library[1].players[1].pbl = '11111';
  d.library[1].former = [{ id: 'p9', number: '1', name: 'Twin' }];
  const out = mergePlayers(d, 'p3', 'p2');
  assert.deepEqual(out.library[1].players.map((p) => p.id), ['p3']);
  const out2 = mergePlayers(d, 'p3', 'p9');
  assert.deepEqual(out2.library[1].players.map((p) => p.id), ['p2', 'p3']);
  assert.equal(out2.library[1].former, undefined);
});

test('joining files with nothing gives an empty page', () => {
  assert.deepEqual(joinFiles('id:x', undefined, undefined), { key: 'id:x', plan: undefined, photo: undefined, colors: undefined, notes: [], players: undefined, updatedAt: 0 });
});
