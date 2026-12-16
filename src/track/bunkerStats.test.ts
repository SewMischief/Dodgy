import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bunkerCard, bunkerFor, pct, type BunkerSpot } from './bunkerStats.ts';
import type { Match, Point, Tournament, TrackEvent } from './types.ts';

const spots: BunkerSpot[] = [
  { id: 'snake', x: 40, y: 100, r: 5 },
  { id: 'dorito', x: 50, y: 15, r: 3 },
  { id: 'dorito-far', x: 100, y: 15, r: 3 },
];

let n = 0;
const ev = (e: Partial<TrackEvent> & Pick<TrackEvent, 'phase' | 'beat' | 'kind' | 'team' | 'player' | 'x' | 'y'>): TrackEvent => ({ id: 'e' + n++, ...e });

const tour: Tournament = {
  id: 't',
  name: 'Test',
  createdAt: 0,
  updatedAt: 0,
  teams: [
    { id: 'up', name: 'Seattle Uprising', players: [{ id: 'a1', number: '7', name: 'Nick Last' }, { id: 'a2', number: '9', name: 'Unknown' }] },
    { id: 'op', name: 'Other Team', players: [{ id: 'b1', number: '3', name: 'Sam Shooter' }] },
  ],
};

function point(events: TrackEvent[], winner: 'A' | 'B', beats: [number, number, number]): Point {
  return { id: 'p' + n++, sideA: 'left', lineupA: ['a1', 'a2'], lineupB: ['b1'], events, winner, beats };
}

function match(points: Point[]): Match {
  return { id: 'm', key: 'k', tournamentId: 't', teamA: 'up', teamB: 'op', pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, createdAt: 0, updatedAt: 0 };
}

test('a spot counts for the nearest bunker it is in, or none', () => {
  assert.equal(bunkerFor(41, 101, spots), 'snake');
  assert.equal(bunkerFor(40, 108, spots), 'snake'); // 8 ft out: inside 5 ft footprint + 4 ft reach
  assert.equal(bunkerFor(40, 111, spots), undefined);
  assert.equal(bunkerFor(75, 60, spots), undefined);
});

test('held beats, breakout, deaths, kills, and wins are counted for the bunker', () => {
  // Point 1: a1 runs to the snake on the breakout and holds it 3 beats, b1 shoots a2 from the far Dorito.
  // Then b1 shoots a1 out of the snake in mid game. Team B wins.
  const p1 = point(
    [
      ev({ phase: 0, beat: 1, kind: 'move', team: 'A', player: 'a1', x: 40, y: 100 }),
      ev({ phase: 0, beat: 1, kind: 'move', team: 'B', player: 'b1', x: 100, y: 15 }),
      ev({ phase: 1, beat: 2, kind: 'out', team: 'A', player: 'a1', x: 40, y: 100, by: { team: 'B', player: 'b1' }, cause: 'Shot' }),
    ],
    'B',
    [1, 2, 0],
  );
  // Point 2: a2 gets to the snake in mid game and shoots b1 from it. Team A wins.
  const p2 = point(
    [
      ev({ phase: 1, beat: 1, kind: 'move', team: 'A', player: 'a2', x: 42, y: 99 }),
      ev({ phase: 1, beat: 2, kind: 'out', team: 'B', player: 'b1', x: 100, y: 15, by: { team: 'A', player: 'a2' }, cause: 'Shot' }),
    ],
    'A',
    [1, 2, 0],
  );
  // Point 3: nobody goes near it; one out has no spot.
  const p3 = point([ev({ phase: 1, beat: 1, kind: 'out', team: 'B', player: 'b1', x: 0, y: 0, spotUnknown: true })], 'A', [1, 1, 0]);
  const c = bunkerCard(['snake'], spots, [{ match: match([p1, p2, p3]), tour }]);

  assert.equal(c.points, 3);
  assert.equal(c.used, 2);
  assert.equal(c.beats, 3 + 3 + 2);
  // p1: breakout beat + mid beat 1 (out on mid beat 2). p2: mid beats 1 and 2.
  assert.equal(c.held, 4);
  assert.equal(c.breakout, 1);
  assert.equal(c.died, 1);
  assert.equal(c.kills, 1);
  assert.equal(c.unknown.outsNoSpot, 1);

  assert.equal(c.teams.length, 1);
  const up = c.teams[0];
  assert.equal(up.team, 'Seattle Uprising');
  assert.deepEqual([up.points, up.beats, up.of, up.breakout, up.died, up.kills, up.won], [2, 4, 8, 1, 1, 1, 1]);

  const a1 = c.players.find((r) => r.playerId === 'a1')!;
  assert.deepEqual([a1.name, a1.points, a1.beats, a1.breakout, a1.died, a1.kills, a1.won], ['Nick Last', 1, 2, 1, 1, 0, 0]);
  const a2 = c.players.find((r) => r.playerId === 'a2')!;
  assert.deepEqual([a2.name, a2.beats, a2.kills, a2.won], ['Unknown', 2, 1, 1]);
  assert.equal(c.unknown.unnamed, 1);

  // The far Dorito: b1 held it and was credited a kill from it; b1 died there too.
  const far = bunkerCard(['dorito-far'], spots, [{ match: match([p1, p2, p3]), tour }]);
  assert.equal(far.kills, 1);
  assert.equal(far.died, 1);
  assert.equal(far.teams[0].team, 'Other Team');

  // A bunker and its mirror twin count together ("this Dorito on your side").
  const both = bunkerCard(['dorito', 'dorito-far'], spots, [{ match: match([p1, p2, p3]), tour }]);
  assert.equal(both.kills, 1);
  assert.equal(both.teams[0].of, 8);
});

test('an untracked layout says nothing instead of zero percent', () => {
  const c = bunkerCard(['snake'], spots, []);
  assert.equal(c.points, 0);
  assert.equal(pct(c.held, c.beats), '–');
  assert.equal(pct(1, 3), '33%');
});
