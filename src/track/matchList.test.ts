import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byDay, dayLabel, groupCopies, inProgress, nowTour, playingNext, scheduledMatch, splitScout, upNext } from './matchList.ts';
import type { MatchSummary } from './store.ts';
import type { Tournament } from './types.ts';

const tour: Tournament = {
  id: 't',
  name: 'World Cup',
  teams: [
    { id: 'u', name: 'Seattle Uprising', ours: true, players: [] },
    { id: 'd', name: 'Tampa Bay Damage', players: [] },
    { id: 'h', name: 'Houston Heat', players: [] },
  ],
  games: [
    { round: 'Bracket A', a: 'd', b: 'u', sa: 0, sb: 0, day: 'Sat', time: '10:20 AM', field: 'Field 2', upcoming: true },
    { round: 'Bracket A', a: 'd', b: 'h', sa: 0, sb: 0, day: 'Fri', time: '9:00 AM', upcoming: true },
    { round: 'Bracket A', a: 'u', b: 'h', sa: 5, sb: 2, day: 'Thu', time: '8:00 AM' },
  ],
  createdAt: 0,
  updatedAt: 0,
};

const sum = (over: Partial<MatchSummary>): MatchSummary => ({ id: 'm', key: 'k', tournamentId: 't', teamA: 'u', teamB: 'h', scoreA: 0, scoreB: 0, points: 0, updatedAt: 0, createdAt: 0, ...over });

test('up next is the earliest unplayed game with no match on this device', () => {
    assert.equal(upNext(tour, [])?.time, '9:00 AM');
    const fri = scheduledMatch(tour, tour.games![1]);
    assert.equal(upNext(tour, [sum({ key: fri.key })])?.time, '10:20 AM');
  });

test('puts our team as A and names the match like the Live page does, so staff copies line up', () => {
    const m = scheduledMatch(tour, tour.games![0]);
    assert.deepEqual([m.teamA, m.teamB], ['u', 'd']);
    assert.equal(m.label, 'Bracket A · Sat · 10:20 AM');
  });

test('hides a match once Game over is tapped on this device’s log, whatever a teammate’s says', () => {
    const groups = groupCopies([sum({ id: '1', key: 'a' }), sum({ id: '2', key: 'b', endedAt: 5 }), sum({ id: '3', key: 'c' }), sum({ id: '4', key: 'c', imported: true, endedAt: 9 })]);
    assert.deepEqual(groups.filter(inProgress).map((g) => g.mine.id), ['1', '3']);
    // With only teammates' logs here, any one of them ends it.
    const theirs = groupCopies([sum({ id: '5', key: 'd', imported: true }), sum({ id: '6', key: 'd', imported: true, endedAt: 9 })]);
    assert.deepEqual(theirs.filter(inProgress), []);
  });

test('splits rows by the day they started', () => {
    const now = new Date(2026, 11, 17, 12).getTime();
    assert.equal(dayLabel(new Date(2026, 11, 17, 7).getTime(), now), 'Today');
    assert.equal(dayLabel(new Date(2026, 11, 16, 23).getTime(), now), 'Yesterday');
    const g = groupCopies([sum({ id: '1', key: 'a', createdAt: now - 1000 }), sum({ id: '2', key: 'b', createdAt: now - 86_400_000 })]);
    assert.deepEqual(byDay(g, now).map((d) => d.day), ['Today', 'Yesterday']);
  });


test('playing next lists each team in the next games once, earliest first', () => {
  assert.deepEqual(playingNext(tour), [
    { teamId: 'd', when: 'Fri 9:00 AM' },
    { teamId: 'h', when: 'Fri 9:00 AM' },
    { teamId: 'u', when: 'Sat 10:20 AM' },
  ]);
  assert.deepEqual(playingNext({ ...tour, games: [] }), []);
});

test('nowTour leads with Home\'s event, else the newest main one', () => {
  const t = (id: string, updatedAt: number, division?: string): Tournament => ({ id, name: id, teams: [], createdAt: 0, updatedAt, division });
  const list = [t('old', 1), t('new', 5), t('wnxl', 9, 'WNXL')];
  const main = (x: Tournament) => !x.division;
  assert.equal(nowTour(list, 'old', main)?.id, 'old');
  assert.equal(nowTour(list, 'gone', main)?.id, 'new');
  assert.equal(nowTour([t('wnxl', 9, 'WNXL')], undefined, main)?.id, 'wnxl');
  assert.equal(nowTour([], undefined, main), undefined);
});

test('splitScout keeps the event on now and its divisions, the rest is old', () => {
  const t = (id: string, name: string, updatedAt: number, division?: string): Tournament => ({ id, name, teams: [], createdAt: 0, updatedAt, division });
  const list = [t('wc21', 'World Cup 2021', 1), t('wc26', 'World Cup 2026', 5), t('wc26w', 'World Cup 2026', 9, 'WNXL'), t('wc25', 'World Cup 2025', 3)];
  const s = splitScout(list, undefined, (x) => !x.division);
  assert.equal(s.now?.id, 'wc26');
  assert.deepEqual(s.current.map((x) => x.id), ['wc26', 'wc26w']);
  assert.deepEqual(s.old.map((x) => x.id), ['wc21', 'wc25']);
  assert.deepEqual(splitScout([], undefined, () => true), { now: undefined, current: [], old: [] });
});

test('with no lead, a finished event and its divisions are old, and one with no event is on', () => {
  const t = (id: string, name: string, updatedAt: number, division?: string): Tournament => ({ id, name, teams: [], createdAt: 0, updatedAt, division });
  const list = [t('wc26', 'World Cup 2026', 5), t('wc26w', 'World Cup 2026', 9, 'WNXL')];
  const main = (x: Tournament) => !x.division;
  assert.deepEqual(splitScout(list, undefined, main, ['wc26']), { now: undefined, current: [], old: list });
  assert.equal(splitScout([...list, t('by hand', 'Practice day', 1)], undefined, main, ['wc26']).now?.id, 'by hand');
  assert.equal(splitScout(list, 'wc26', main, ['wc26']).now?.id, 'wc26', 'picked on purpose');
});

test('up next moves on once a game’s time is past, and Monday comes last in Friday to Monday', () => {
  const g = (day: string, time?: string) => ({ round: 'A', a: 'd', b: 'h', sa: 0, sb: 0, day, time, upcoming: true });
  const t = { ...tour, games: [g('Mon', '8:00 AM'), g('Sun', '1:00 PM'), g('Fri', '9:00 AM'), g('Sat')] };
  // Friday, November 13, 2026.
  const at = (d: number, h: number, min = 0) => new Date(2026, 10, d, h, min).getTime();
  const next = (now: number, start: string | undefined = '2026-11-13') => upNext(t, [], start, now)?.day;
  assert.equal(next(at(1, 12)), 'Fri');
  // Games run late: it stays an hour.
  assert.equal(next(at(13, 9, 59)), 'Fri');
  assert.equal(next(at(13, 10, 1)), 'Sat');
  assert.equal(next(at(14, 23)), 'Sat');
  assert.equal(next(at(15, 8)), 'Sun');
  assert.equal(next(at(16, 0)), 'Mon');
  assert.equal(next(at(17, 9)), undefined);
  assert.deepEqual(playingNext(t, '2026-11-13', at(16, 0)).map((x) => x.when), ['Mon 8:00 AM', 'Mon 8:00 AM']);
  // The event starts Thursday or Saturday: the same Friday.
  assert.equal(next(at(13, 10, 1), '2026-11-12'), 'Sat');
  assert.equal(next(at(13, 10, 1), '2026-11-14'), 'Sat');
  // Without its first day, nothing is known to be past.
  assert.equal(upNext(t, [], undefined, at(17, 9))?.day, 'Fri');
});
