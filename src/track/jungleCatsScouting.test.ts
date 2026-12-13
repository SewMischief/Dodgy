// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCOUTS, TEAM_NOTE, playerNotes, scoutRoster, withPhotos } from './jungleCatsScouting.ts';
import type { Team } from './types';

const roster = ['Justin Bailey', 'Joey Dipolito', 'Michael McGowan', 'Joseph Oller', 'Aaron Pate', 'Alexander Povilaitis', 'Aaron Rios', 'Aaron Smith', 'Davis Stephens', 'Ronny Tiner'];
const team = (): Team => ({ id: 'wc26-junglecats', name: 'Atlanta Jungle Cats', players: roster.map((name, i) => ({ id: `wc26-junglecats-p${i + 1}`, number: '', name })) });
const by = (t: Team, name: string) => t.players.find((p) => p.name === name)!;

test('Jungle Cats: Goldy numbers, nicknames, and positions go on the roster', () => {
  const base = team();
  base.players[2].number = '8'; // McGowan, from the Pro Paintball DB seed
  const t = scoutRoster(base);
  assert.equal(by(t, 'Michael "Mike" McGowan').number, '5');
  assert.equal(by(t, 'Joey Dipolito').position, 'Back');
  assert.equal(by(t, 'Alexander "Alex" Povilaitis').number, '808');
  assert.equal(by(t, 'Justin Bailey').number, '', 'players not in the slides are left alone');
});

test('Jungle Cats: unsure number and name are flagged, and missing players are added once', () => {
  const t = scoutRoster(team());
  assert.equal(by(t, 'Joseph Oller').number, '21', 'the World Cup video showed 21');
  assert.match(by(t, 'Joseph Oller').notes!, /Number not sure/);
  assert.match(by(t, 'John/Wesley Ward').notes!, /First name not sure/);
  assert.equal(t.players.length, 13);
  assert.equal(scoutRoster(t).players.length, 13);
});

test('Jungle Cats: numbers typed on the device are kept', () => {
  const base = team();
  base.players[9].number = '99';
  assert.equal(by(scoutRoster(base), 'Ronny Tiner').number, '99');
});

test('Jungle Cats: "Tendency????" stays blank, with no question marks anywhere', () => {
  const alex = SCOUTS.find((s) => s.name.includes('Povilaitis'))!;
  assert.deepEqual(playerNotes(alex), []);
  const all = SCOUTS.flatMap(playerNotes).join(' ') + TEAM_NOTE;
  assert.doesNotMatch(all, /\?\?/);
  assert.match(TEAM_NOTE, /^Cincy:/);
});

test('Jungle Cats: headshots go on by roster spot, and a photo already picked is kept', () => {
  const base = scoutRoster(team());
  base.players[1].photo = 'mine';
  const t = withPhotos(base, { '2': 'slide-dipolito', '3': 'slide-mcgowan', '13': 'slide-ward' });
  assert.equal(by(t, 'Joey Dipolito').photo, 'mine');
  assert.equal(by(t, 'Michael "Mike" McGowan').photo, 'slide-mcgowan');
  assert.equal(by(t, 'John/Wesley Ward').photo, 'slide-ward');
  assert.equal(by(t, 'Justin Bailey').photo, undefined);
});
