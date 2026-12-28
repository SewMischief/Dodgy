import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanTrip, fillIn, matchTrip, sameTrip, tripInfo, tripProblem, type TeamTrip } from './teamTrip.ts';

const trip = (id: string, name: string, version = 1): TeamTrip => ({ id, name, version, by: 'Goldy', place: '', start: '', end: '', teams: [] });

test('only the name, place, dates, and team names go to the team', () => {
  const teams = [{ name: ' Uprising ', players: [{ name: 'Sam' }] }, { name: '' }, { name: 'Heat' }, { name: 'Heat' }];
  const e = { name: 'Test Open 2027', notes: 'private', place: 'Tampa ', start: '2027-03-01', checklist: [{ id: 'a', text: 'private' }] };
  assert.deepEqual(tripInfo(e, teams), { name: 'Test Open 2027', place: 'Tampa', start: '2027-03-01', end: '', teams: ['Uprising', 'Heat'] });
});

test('an event finds its trip by the kept id, then by name, and asks when unsure', () => {
  const trips = [trip('world-cup-2026', 'World Cup 2026'), trip('b', 'Test Open 2027')];
  assert.deepEqual(matchTrip({ name: 'world cup  2026' }, trips), { kind: 'found', trip: trips[0] });
  assert.deepEqual(matchTrip({ name: 'Renamed 2027', teamTrip: { id: 'b', version: 1 } }, trips), { kind: 'found', trip: trips[1] });
  assert.equal(matchTrip({ name: 'Test Opener 2027' }, trips).kind, 'ask');
  assert.equal(matchTrip({ name: 'Twice' }, [trip('x', 'Twice'), trip('y', 'Twice')]).kind, 'ask');
  const dallas = trip('dallas-2027', 'Dallas 2027', 3);
  assert.deepEqual(matchTrip({ name: 'Dallas 2027' }, [...trips, dallas]), { kind: 'found', trip: dallas });
  assert.equal(matchTrip({ name: 'Dallas Open 2027' }, [...trips, dallas]).kind, 'ask', 'a name a little different is never sent as a second trip by itself');
  assert.deepEqual(matchTrip({ name: 'First' }, []), { kind: 'new' });
});

test('a send whose answer never came goes again under the same id; one removed since asks first', () => {
  assert.deepEqual(matchTrip({ name: 'A', teamTrip: { id: 'n', version: 0 } }, [trip('b', 'B')]), { kind: 'new', id: 'n' });
  assert.deepEqual(matchTrip({ name: 'A', teamTrip: { id: 'n', version: 2 } }, [trip('b', 'A')]), { kind: 'removed' });
});

test('what the event doesn’t have yet keeps the trip’s value, since a save replaces the whole trip', () => {
  const there = { ...trip('dallas-2027', 'Dallas 2027', 3), place: 'Dallas, TX', start: '2027-02-05', end: '2027-02-07', teams: ['Heat'] };
  assert.deepEqual(fillIn(tripInfo({ name: 'Dallas Open 2027' }, []), there), { name: 'Dallas Open 2027', place: 'Dallas, TX', start: '2027-02-05', end: '2027-02-07', teams: ['Heat'] });
  const mine = tripInfo({ name: 'A', place: 'Waco', start: '2027-02-04', end: '2027-02-06' }, [{ name: 'Impact' }]);
  assert.deepEqual(fillIn(mine, there), mine);
  assert.deepEqual(fillIn(mine), mine);
});

test('what Logistics would refuse is said before sending', () => {
  const ok = tripInfo({ name: 'Test Open 2027', start: '2027-03-01', end: '2027-03-04' }, []);
  assert.equal(tripProblem(ok), undefined);
  assert.match(tripProblem({ ...ok, end: '2027-02-01' })!, /before the first day/);
  assert.match(tripProblem({ ...ok, name: 'x'.repeat(61) })!, /name is too long/);
  assert.match(tripProblem({ ...ok, place: 'x'.repeat(81) })!, /place is too long/);
});

test('answers are checked before use, and anything extra is dropped', () => {
  assert.equal(cleanTrip({ id: 'a b', version: 1 }), null);
  assert.equal(cleanTrip({ id: 'a' }), null);
  const t = cleanTrip({ ...trip('a', 'A'), house: '1 Main St', teams: ['Heat', 7] })!;
  assert.ok(!('house' in t));
  assert.ok(sameTrip(t, { name: 'A', place: '', start: '', end: '', teams: ['Heat'] }));
});

test('Field Day has no events, so it never ships this', () => {
  assert.doesNotMatch(readFileSync(new URL('../field/FieldApp.tsx', import.meta.url), 'utf8'), /EventHome|SendToTeam/);
});
