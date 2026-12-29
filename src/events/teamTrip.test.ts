import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changes, cleanTrip, compare, matchTrip, mix, nameHere, notHere, offered, sameTrip, toAdd, tripInfo, tripProblem, type TeamTrip } from './teamTrip.ts';
import type { TripInfo } from './types.ts';

const info = (o: Partial<TripInfo> = {}): TripInfo => ({ name: 'Test Open', place: '', start: '', end: '', teams: [], ...o });
const trip = (id: string, o: Partial<TeamTrip> = {}): TeamTrip => ({ id, version: 1, by: 'Goldy', ...info(), ...o });
const JUNE = { start: '2027-06-01', end: '2027-06-03' };

test('only the name, place, dates, and team names go to the team', () => {
  const teams = [{ name: ' Uprising ', players: [{ name: 'Sam' }] }, { name: '' }, { name: 'Heat' }, { name: 'heat' }];
  const e = { name: 'Test Open 2027', notes: 'private', place: 'Tampa ', start: '2027-06-01', checklist: [{ id: 'a', text: 'private' }] };
  assert.deepEqual(tripInfo(e, teams), info({ name: 'Test Open 2027', place: 'Tampa', start: '2027-06-01', teams: ['Uprising', 'heat'] }));
});

// Dodgy puts a year on every event's name: the first day's, or this year's when there's no first day.
test('a year that only one of them has doesn’t make them two', () => {
  const same = (name: string, start: string, t: Partial<TripInfo>) => sameTrip({ name, start }, info(t));
  assert.ok(same('test  open 2027', '', JUNE));
  assert.ok(same('Test Open 2027', '2027-05-30', JUNE), 'dates a little apart');
  assert.ok(same('Test Open 2027', '', {}), 'neither has dates yet');
  assert.ok(same('Test Open 2026', '', JUNE), 'made in December, with no first day');
  assert.ok(!same('Test Open 2026', '2026-06-01', JUNE), 'the dates disagree');
  assert.ok(!same('Test Open 2027', '2027-09-01', JUNE), 'the dates disagree in the same year');
  assert.ok(!same('Test Open 2028', '', JUNE), 'next year’s isn’t this year’s trip');
  assert.ok(!same('Fake City 2027', '', JUNE));
});

test('two years are always two trips, and the same name and year is one whatever the dates', () => {
  assert.ok(!sameTrip({ name: 'Test Cup 2026' }, info({ name: 'Test Cup 2027' })));
  assert.ok(sameTrip({ name: 'Test Cup 2026', start: '2026-06-01' }, info({ name: 'Test Cup 2026', start: '2026-10-01' })));
});

test('an event keeps its own name, unless it had the wrong year or the trip is really called something else', () => {
  const named = (name: string, t: Partial<TripInfo>, start?: string) => nameHere({ name, start }, info(t));
  assert.equal(named('Test Open 2027', JUNE), 'Test Open 2027');
  assert.equal(named('Test Open 2026', {}), 'Test Open 2026');
  assert.equal(named('Test Open 2026', JUNE), 'Test Open 2027');
  assert.equal(named('Test Open 2027', { name: 'Fake City', ...JUNE }), 'Fake City 2027');
});

test('an event finds its trip by the kept id, then by name, and asks when unsure', () => {
  const trips = [trip('cup', { name: 'Test Cup 2026' }), trip('fake-city-2027', { name: 'Test Open', ...JUNE, version: 3 })];
  const kind = (name: string, teamTrip?: { id: string; version: number }, list = trips) => matchTrip({ name, teamTrip }, list);
  assert.deepEqual(kind('test cup  2026'), { kind: 'found', trip: trips[0] });
  assert.deepEqual(kind('Test Open 2027'), { kind: 'found', trip: trips[1] });
  assert.deepEqual(kind('Renamed 2027', { id: 'cup', version: 1 }), { kind: 'found', trip: trips[0] });
  assert.deepEqual(kind('Test Open 2026'), { kind: 'found', trip: trips[1] }, 'typed with no first day');
  for (const near of ['Fake City 2027', 'Test Opener 2027', 'Test Cup 2027']) assert.deepEqual(kind(near), { kind: 'ask' }, `${near} is never sent as a second trip by itself`);
  assert.deepEqual(kind('Twice', undefined, [trip('x', { name: 'Twice' }), trip('y', { name: 'Twice' })]), { kind: 'ask' });
  const [year, none] = [trip('x', { name: 'Test Cup 2026' }), trip('y', { name: 'Test Cup' })];
  assert.deepEqual(kind('Test Cup 2026', undefined, [none, year]), { kind: 'found', trip: year }, 'the very same name comes first');
  assert.deepEqual(kind('First', undefined, []), { kind: 'new' });
});

test('a send whose answer never came goes again under the same id, unless another device’s got there first', () => {
  const sent = { name: 'Test Open 2027', teamTrip: { id: 'n', version: 0 } };
  assert.deepEqual(matchTrip(sent, [trip('b', { name: 'B' })]), { kind: 'new', id: 'n' });
  const other = trip('m', JUNE);
  assert.deepEqual(matchTrip(sent, [other]), { kind: 'found', trip: other });
});

test('one taken off the team’s app since asks before it goes again', () => {
  assert.deepEqual(matchTrip({ name: 'A', teamTrip: { id: 'n', version: 2 } }, [trip('b', { name: 'B' })]), { kind: 'removed' });
});

test('trips that aren’t events here yet', () => {
  const trips = [trip('a', { name: 'Test Cup 2026' }), trip('b', JUNE), trip('c', { name: 'New One' })];
  assert.deepEqual(notHere(trips, [{ name: 'Renamed 2026', teamTrip: { id: 'a', version: 1 } }, { name: 'Test Open 2027' }]).map((t) => t.id), ['c']);
});

// ---- Mixing ------------------------------------------------------------------------------------

const both = info({ place: 'Tampa', ...JUNE, teams: ['Heat', 'Impact', 'Dynasty'] });

test('the first time, each fills in what the other doesn’t have, and the teams are joined', () => {
  assert.deepEqual(mix(info({ name: 'Test Open 2027' }), both), { info: both, clash: [] });
  assert.deepEqual(mix({ ...both, name: 'Test Open 2027' }, info()).info, both);
  const teams = mix(info({ teams: ['heat', 'X-Factor'] }), both).info.teams;
  assert.deepEqual(teams, ['Heat', 'Impact', 'Dynasty', 'X-Factor'], '2 teams never replace 3');
});

test('a send keeps the team’s name, unless the event was really renamed', () => {
  const there = { ...both, ...JUNE };
  for (const name of ['Test Open 2027', 'Test Open 2026']) assert.equal(mix(info({ name }), there).info.name, 'Test Open');
  assert.equal(mix({ ...both, name: 'Test Open 2027' }, there, both).info.name, 'Test Open');
  assert.equal(mix({ ...both, name: 'Test Open 2027', start: '2027-08-01', end: '2027-08-03' }, there, both).info.name, 'Test Open', 'moved to other dates isn’t renamed');
  assert.equal(mix({ ...both, name: 'Fake City 2027' }, there, both).info.name, 'Fake City 2027');
});

test('where each has something else, the trip’s counts until someone picks the event’s', () => {
  const mine = info({ name: 'Fake City 2027', place: 'Old Town', start: '2027-06-02', end: '2027-06-03' });
  assert.deepEqual(mix(mine, both), { info: both, clash: ['name', 'place', 'dates'] });
  const picked = mix(mine, both, undefined, ['place', 'dates']);
  assert.deepEqual(picked.info, { ...both, place: 'Old Town', start: '2027-06-02' });
  assert.deepEqual(picked.clash, ['name', 'place', 'dates'], 'still listed, so it can be changed back');
});

test('after that, only what changed since goes, and nobody’s change is put back', () => {
  const mine = { ...both, place: 'Orlando', teams: ['Heat', 'Impact', 'Dynasty', 'X-Factor'] };
  const theirs = { ...both, end: '2027-06-04', teams: ['Heat', 'Impact', 'Dynasty', 'Aftershock'] };
  assert.deepEqual(mix(mine, theirs, both), { info: { ...both, place: 'Orlando', end: '2027-06-04', teams: ['Heat', 'Impact', 'Dynasty', 'Aftershock', 'X-Factor'] }, clash: [] });
});

test('a team comes off only when one side took it off since', () => {
  const without = (t: string) => ({ ...both, teams: both.teams.filter((x) => x !== t) });
  assert.deepEqual(mix(without('Heat'), both, both).info.teams, ['Impact', 'Dynasty'], 'taken off here');
  assert.deepEqual(mix(both, without('Heat'), both).info.teams, ['Impact', 'Dynasty'], 'taken off the trip: this device doesn’t put it back');
  assert.deepEqual(mix(info(), both, both).info.teams, both.teams, 'no teams here yet erases none there');
  assert.deepEqual(mix(both, info(), both).info.teams, both.teams, 'and the other way');
});

test('something cleared on purpose is cleared, and both changing the same thing is a clash', () => {
  assert.equal(mix({ ...both, place: '' }, both, both).info.place, '');
  const two = mix({ ...both, place: 'Old Town' }, { ...both, place: 'New Town' }, both);
  assert.deepEqual([two.info.place, two.clash], ['New Town', ['place']]);
});

test('what’s new and what comes off are said in words', () => {
  assert.deepEqual(changes(both, both), { more: [], off: [] });
  assert.deepEqual(changes(both, { ...both, name: 'Other', end: '2027-06-04', teams: ['heat', 'X-Factor'] }), { more: ['the name', 'the dates', 'X-Factor'], off: ['Impact', 'Dynasty'] });
  assert.deepEqual(changes(both, { ...both, place: '', start: '', end: '' }), { more: [], off: ['the place', 'the dates'] });
  assert.deepEqual(changes(info(), info({ teams: ['A', 'B', 'C', 'D'] })).more, ['4 teams']);
});

test('what a send would do is said for both sides, and a team that stays here isn’t said to come off', () => {
  const there = trip('t', { ...both, version: 2, teams: ['Heat', 'Aftershock'] });
  const event = { name: 'Test Open 2026', ...JUNE, teamTrip: { id: 't', version: 1, was: { ...both, place: '' } } };
  const teams = ['Heat', 'Impact', 'Dynasty', 'X-Factor'].map((name) => ({ name }));
  const c = compare(event, teams, there, (name) => name === 'Dynasty');
  assert.deepEqual(c.forTeam, { more: ['X-Factor'], off: [] });
  assert.deepEqual(c.forEvent, { more: ['the name', 'the place', 'Aftershock'], off: ['Impact'] });
  assert.equal(c.same, false);
  const other = compare({ ...event, teamTrip: { ...event.teamTrip, id: 'another' } }, teams, there, () => false);
  assert.deepEqual(other.forEvent.off, [], 'what it last had with another trip says nothing about this one');
  assert.ok(compare({ name: 'Test Open 2027', place: 'Tampa', ...JUNE }, both.teams.map((name) => ({ name })), trip('t', both), () => false).same);
});

// ---- The format --------------------------------------------------------------------------------

test('what Logistics would refuse is said before sending', () => {
  const ok = info(JUNE);
  assert.equal(tripProblem(ok), undefined);
  assert.match(tripProblem({ ...ok, end: '2027-05-01' })!, /before the first day/);
  assert.match(tripProblem({ ...ok, name: 'x'.repeat(61) })!, /name is too long/);
  assert.match(tripProblem({ ...ok, place: 'x'.repeat(81) })!, /place is too long/);
});

test('answers are checked before use, and anything extra is dropped', () => {
  assert.equal(cleanTrip({ id: 'a b', version: 1 }), null);
  assert.equal(cleanTrip({ id: 'a' }), null);
  assert.deepEqual(cleanTrip({ ...trip('a'), house: '1 Main St', start: 'soon', teams: ['Heat', 7] }), trip('a', { teams: ['Heat'] }));
});

test('Field Day has no events, so it never ships this', () => {
  assert.doesNotMatch(readFileSync(new URL('../field/FieldApp.tsx', import.meta.url), 'utf8'), /EventHome|SendToTeam/);
});

test('a trip is only offered to teammates once it’s everyone’s default, or their event already has it', () => {
  const trips = ['a', 'b', 'c'].map((id): TeamTrip => ({ id, version: 1, by: '', name: id, place: '', start: '', end: '', teams: [] }));
  const ids = (more: { canSend?: boolean; default?: string }, linked?: string) => offered({ canSend: false, trips, ...more }, linked).map((t) => t.id);
  assert.deepEqual(ids({ canSend: true }), ['a', 'b', 'c']);
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ default: '' }), []);
  assert.deepEqual(ids({ default: 'b' }), ['b']);
  assert.deepEqual(ids({ default: 'b' }, 'c'), ['b', 'c']);
});

test('the list of events offers whoever sends trips the ones that aren’t here yet and aren’t over', () => {
  const trips = [trip('here', { name: 'Here Open' }), trip('typed', { name: 'Typed Open' }), trip('old', { name: 'Old Open', start: '2026-03-01', end: '2026-03-03' }), trip('on', { name: 'On Open', start: '2026-12-26', end: '2026-12-29' }), trip('soon', { name: 'Soon Open', start: '2027-02-01' }), trip('dates', { name: 'No Dates Yet' })];
  const events = [{ name: 'Renamed 2027', teamTrip: { id: 'here', version: 1 } }, { name: 'Typed Open 2027' }];
  const ids = (canSend: boolean, shown = '') => toAdd({ canSend, default: shown, trips }, events, '2026-12-29').map((t) => t.id);
  assert.deepEqual(ids(true), ['on', 'soon', 'dates']);
  assert.deepEqual(ids(false, 'soon'), [], 'a teammate gets the default on Home without asking, and may have deleted it');
});
