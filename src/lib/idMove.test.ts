import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlan, idReport, planIds, type IdInput } from './idMove.ts';
import type { Tournament } from '../track/types';

const tour = (id: string, createdAt: number, teams: Tournament['teams'], extra: Partial<Tournament> = {}): Tournament => ({ id, name: id, teams, createdAt, updatedAt: createdAt, ...extra });
let n = 0;
const ids = () => 'new' + ++n;

const base = (): IdInput => ({
  library: [
    { id: 'L-ny', key: 'ny xtreme', name: 'NY Xtreme', players: [{ id: 'P-nick', number: '7', name: 'Nick Last' }], updatedAt: 1 },
    { id: 'L-sp', key: 'ny xtreme', name: 'NY Xtreme', division: 'Semi-Pro X-Ball', players: [], updatedAt: 1 },
  ],
  tours: [
    tour('t26', 2026, [{ id: 'a', name: 'NY  Xtreme', players: [{ id: 'x1', number: '7', name: 'nick last' }] }, { id: 'b', name: 'Jungle Cats', players: [{ id: 'j1', number: '1', name: 'Jo Cat' }] }]),
    tour('t21', 2021, [{ id: 'a', name: 'NY Xtreme', players: [{ id: 'old1', number: '9', name: 'Old Timer' }, { id: 'x7', number: '7', name: 'Nick Last' }] }, { id: 'b', name: 'Jungle Cats', players: [{ id: 'j9', number: '9', name: 'Gone Cat' }] }]),
  ],
  files: [
    { key: 'ny xtreme', players: ['nick last', 'old timer', 'who is this'] },
    { key: 'a team we never played', players: [] },
  ],
  events: [{ id: 'e1', name: 'World Cup 2026', tournamentId: 't26' }],
  layouts: [{ id: 'l1', name: 'Field', eventId: 'e1', eventName: 'World Cup' }, { id: 'l2', name: 'Same', eventId: 'e1', eventName: 'World Cup 2026' }],
});

test('every tournament team links to its Library team by name and division, spelling aside', () => {
  n = 0;
  const p = planIds(base(), ids, 5);
  assert.deepEqual(p.teamLinks.filter((l) => l.teamId === 'a').map((l) => l.lib), ['L-ny', 'L-ny'], 'Pro NY links to the Pro Library team, not the Semi-Pro one');
  assert.equal(p.newTeams.length, 1, 'Jungle Cats are new to the Library, added once');
  assert.equal(p.newTeams[0].name, 'Jungle Cats');
  assert.deepEqual(p.newTeams[0].players.map((x) => x.name), ['Jo Cat'], 'a new team takes its newest roster');
  assert.deepEqual(p.teamLinks.filter((l) => l.teamId === 'b').map((l) => l.lib), [p.newTeams[0].id, p.newTeams[0].id]);
});

test('players keep one id across tournaments; old roster players are kept as former players', () => {
  n = 0;
  const p = planIds(base(), ids, 5);
  const pid = (tourId: string, playerId: string) => p.playerLinks.find((l) => l.tourId === tourId && l.playerId === playerId)?.pid;
  assert.equal(pid('t26', 'x1'), 'P-nick');
  assert.equal(pid('t21', 'x7'), 'P-nick', 'same person, different tournament id, same permanent id');
  assert.equal(pid('t21', 'old1'), 'old1');
  assert.deepEqual(p.former.map((f) => [f.lib, f.player.name]), [['L-ny', 'Old Timer'], [p.newTeams[0].id, 'Gone Cat']]);
});

test('team pages and player notes move to ids; anything unmatched is listed and left alone', () => {
  n = 0;
  const p = planIds(base(), ids, 5);
  assert.deepEqual(p.fileMoves, [{ from: 'ny xtreme', to: 'L-ny', players: { 'nick last': 'P-nick', 'old timer': 'old1' } }]);
  assert.deepEqual(p.strayFiles, ['a team we never played']);
  assert.deepEqual(p.strayPlayerNotes, [{ team: 'NY Xtreme', player: 'who is this' }]);
});

test('drifted copies of the event name are listed', () => {
  const p = planIds(base(), ids, 5);
  assert.deepEqual(p.eventNames.map((e) => [e.kind, e.id, e.has]), [['layout', 'l1', 'World Cup'], ['tournament', 't26', '']]);
});

test('two Library teams with one name in one division: the fuller one is used, and both are listed', () => {
  const inp = base();
  inp.library.push({ id: 'L-ny2', key: 'ny xtreme', name: 'NY Xtreme', players: [], updatedAt: 2 });
  const p = planIds(inp, ids, 5);
  assert.deepEqual(p.twins.map((t) => [t.picked, t.ids]), [['L-ny', ['L-ny', 'L-ny2']]]);
  assert.ok(p.teamLinks.filter((l) => l.teamId === 'a').every((l) => l.lib === 'L-ny'));
});

test('the plan never changes what it was given', () => {
  const inp = base();
  const before = JSON.stringify(inp);
  planIds(inp, ids, 5);
  assert.equal(JSON.stringify(inp), before);
});

test('the dry run reads plainly and says nothing changed', () => {
  const r = idReport(planIds(base(), ids, 5));
  assert.match(r[0], /4 tournament entries link to 2 Library teams\. 1 would be added to the Library: Jungle Cats\./);
  assert.match(r.join('\n'), /Left as they are \(no team by that name\): a team we never played\./);
  assert.equal(r[r.length - 1], 'Nothing was changed.');
});

test('Division 2 and other numbered divisions are left out of the IDs', () => {
  const inp = base();
  inp.tours.push(tour('d2', 2026, [{ id: 'z', name: 'Brand New D2', players: [{ id: 'z1', number: '3', name: 'Zed' }] }], { division: 'Division 2 X-Ball' }));
  const p = planIds(inp, ids, 5);
  assert.ok(!p.newTeams.some((t) => t.name === 'Brand New D2'));
  assert.ok(!p.teamLinks.some((l) => l.tourId === 'd2'));
});

test('the move links everything, keeps every note, and moves each page once', () => {
  n = 0;
  const inp = base();
  const plan = planIds(inp, ids, 5);
  const files = {
    'ny xtreme': { key: 'ny xtreme', plan: 'Push the snake', notes: [{ id: 'n1' }], players: { 'nick last': { notes: [{ id: 'a' }] }, 'old timer': { notes: [{ id: 'b' }] }, 'who is this': { notes: [{ id: 'c' }] } } },
    'a team we never played': { key: 'a team we never played', notes: [] },
  };
  const out = applyPlan(plan, { tours: inp.tours, library: inp.library, files, events: inp.events });
  const ny26 = out.tours.find((t) => t.id === 't26')!.teams.find((t) => t.id === 'a')!;
  assert.equal(ny26.lib, 'L-ny');
  assert.equal(ny26.players[0].pid, 'P-nick');
  assert.equal(out.tours.find((t) => t.id === 't26')!.event, 'World Cup 2026');
  assert.deepEqual(out.library.find((t) => t.id === 'L-ny')!.former!.map((p) => p.name), ['Old Timer']);
  assert.ok(out.library.some((t) => t.name === 'Jungle Cats'));
  const page = out.write['id:L-ny'];
  assert.equal(page.plan, 'Push the snake');
  assert.deepEqual(Object.keys(page.players!).sort(), ['id:P-nick', 'id:old1', 'who is this']);
  assert.deepEqual(out.drop, ['ny xtreme']);
  assert.deepEqual(out.layoutNames, [{ id: 'l1', name: 'World Cup 2026' }]);
  // Running it again on the moved data changes nothing more: no new teams, no second former player.
  const again = planIds({ ...inp, tours: out.tours, library: out.library, files: [] }, ids, 5);
  assert.equal(again.newTeams.length, 0);
  assert.equal(again.former.length, 0);
});
