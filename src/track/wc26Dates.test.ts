// V4 (Dec 25): the built-in broadcast matches showed the day Dodgy was first opened, not the day they were played.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WC26_BROADCAST, withPlayedDay } from './wc26Dates.ts';
import { byDay, groupCopies } from './matchList.ts';
import type { Match } from './types.ts';

const match = (id: string, at: number) => ({ id, key: id, tournamentId: 't', teamA: 'a', teamB: 'b', pitA: 'left', points: [], timeoutsA: 0, timeoutsB: 0, createdAt: at, updatedAt: at }) as Match;

test('broadcast matches sit under the day they were played, in a fixed order, with no made-up time', () => {
  const now = new Date(2026, 11, 25, 15).getTime();
  const done = WC26_BROADCAST.map((id) => withPlayedDay(match(id, now)));
  const days = byDay(groupCopies(done as never), now);
  assert.equal(days.length, 1);
  assert.match(days[0].day, /15/);
  assert.ok(done.every((m) => m.dayOnly && m.updatedAt === now));
  assert.deepEqual([...done].sort((a, b) => a.createdAt - b.createdAt).map((m) => m.id), WC26_BROADCAST);
});

test("matches scouted on this device keep the time they were started, and a second run changes nothing", () => {
  const own = match('mine', 5);
  assert.equal(withPlayedDay(own), own);
  const once = withPlayedDay(match(WC26_BROADCAST[0], 5));
  assert.equal(withPlayedDay(once), once);
});
