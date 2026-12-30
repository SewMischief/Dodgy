// A penalty pulls each player once: someone already out can't go out again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Match, Point, Tournament, TrackEvent } from './types';

const { pull, wasOut } = await import('./penalty.ts');
const { computeStats } = await import('./stats.ts');
const { bunkerCard } = await import('./bunkerStats.ts');

let n = 0;
const ev = (kind: TrackEvent['kind'], player: string, more: Partial<TrackEvent> = {}): TrackEvent => ({ id: 'e' + n++, phase: 1, beat: 2, kind, team: 'A', player, x: 20, y: 30, ...more });
const point = (events: TrackEvent[], more: Partial<Point> = {}): Point => ({ id: 'p', sideA: 'left', lineupA: ['a1', 'a2', 'a3', 'a4', 'a5'], lineupB: ['b1'], events, beats: [1, 0, 0], started: true, steps: {}, ...more });
const END = { phase: 2 as const, beat: 9999 };
const gone = (player: string) => ev('out', player, { cause: 'Pulled on penalty' });
const outs = (p: Point) => p.events.filter((e) => e.kind === 'out').map((e) => e.player);

test('the player it’s on is pulled, with the teammates picked', () => {
  const flag = ev('penalty', 'a1', { level: 'minor' });
  const p = pull(point([flag]), flag.id, ['a2'], 'major', END, gone);
  assert.deepEqual(outs(p), ['a1', 'a2']);
  assert.deepEqual([p.events[0].level, p.events[0].pulled], ['major', ['a2']]);
  assert.equal(wasOut(point([flag]), flag, END), false);
});

test('already out before the penalty: only the teammates are pulled', () => {
  const [shot, flag] = [ev('out', 'a1', { cause: 'Shot' }), ev('penalty', 'a1')];
  const p = point([shot, flag]);
  assert.equal(wasOut(p, flag, END), true);
  assert.deepEqual(outs(pull(p, flag.id, ['a2'], 'minor', END, gone)), ['a1', 'a2']);
  assert.equal(pull(p, flag.id, ['a2'], 'minor', END, gone).events[0], shot, 'their own out stays as it was');
});

test('picking again replaces the first pick, and nobody else’s out', () => {
  const [first, second] = [ev('penalty', 'a1'), ev('penalty', 'a2')];
  const one = pull(point([first]), first.id, ['a2'], 'minor', END, gone);
  const again = pull(one, first.id, ['a3'], 'minor', END, gone);
  assert.deepEqual(outs(again), ['a1', 'a3']);
  assert.equal(wasOut(one, one.events[0], END), false, 'out because of it isn’t out before it');
  // A2 was pulled for the first one, so the second one pulls only A3.
  const both = { ...one, events: [...one.events, second] };
  assert.equal(wasOut(both, second, END), true);
  const p = pull(both, second.id, ['a3'], 'minor', END, gone);
  assert.deepEqual(outs(p), ['a1', 'a2', 'a3']);
  assert.equal(p.events.find((e) => e.kind === 'out' && e.player === 'a2'), one.events.find((e) => e.kind === 'out' && e.player === 'a2'));
});

test('in a point with moments, out later in it isn’t out yet', () => {
  const [flag, later] = [ev('penalty', 'a1', { phase: 0, beat: 1 }), ev('out', 'a3', { phase: 1, beat: 3 })];
  const p = point([flag, later], { steps: undefined, beats: [1, 3, 0] });
  assert.deepEqual(outs(pull(p, flag.id, ['a3'], 'minor', { phase: 0, beat: 1 }, gone)), ['a3', 'a1', 'a3']);
});

test('a game saved with someone out twice counts them out once', () => {
  const p = point([ev('out', 'a1', { cause: 'Shot' }), ev('penalty', 'a1'), gone('a1'), gone('a2')], { done: true, winner: 'B', beats: [1, 3, 1] });
  const match: Match = { id: 'm', key: 'k', tournamentId: 't', teamA: 'A', teamB: 'B', pitA: 'left', points: [p], timeoutsA: 0, timeoutsB: 0, createdAt: 1, updatedAt: 1 };
  const tour = { id: 't', name: 'T', teams: [{ id: 'A', name: 'A', players: [] }, { id: 'B', name: 'B', players: [] }], createdAt: 1, updatedAt: 1 } as unknown as Tournament;
  assert.deepEqual(computeStats([{ match, tour }], { teamId: 'A' }).team!.lostByPhase, [0, 2, 0]);
  assert.equal(computeStats([{ match, tour }], { teamId: 'A' }).team!.aliveAtPhase[2].sum, 3);
  assert.deepEqual(computeStats([{ match, tour }], { teamId: 'B' }).team!.killedByPhase, [0, 1, 0], 'being pulled on a penalty is a player lost, not one the other team eliminated');
});

test('and once on the card of the bunker they were in', () => {
  const events = [ev('out', 'a1', { by: { team: 'B', player: 'b1' } }), ev('penalty', 'a1'), gone('a1')];
  for (const steps of [{ 'A:a1': [null], 'B:b1': [null] }, undefined]) {
    const p = point(events, { done: true, winner: 'B', beats: [1, 3, 1], steps });
    const match = { id: 'm', teamA: 'A', teamB: 'B', points: [p] } as unknown as Match;
    const card = bunkerCard(['one'], [{ id: 'one', x: 20, y: 30, r: 3 }], [{ match }]);
    assert.deepEqual([card.died, card.teams[0].died, card.players[0].died], [1, 1, 1], steps ? 'steps of their own' : 'team moments');
  }
});
