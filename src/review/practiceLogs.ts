// A made-up game with six made-up scouts, to try the combined game on (Goldy, Dec 28: a sandbox). Always the same one,
// kept only while it's open: nothing here is saved, and it never counts in Stats.
import { fieldOn } from '../track/combineSaved';
import { putMove, setStep, type Own } from '../track/ownSteps';
import { startSpot } from '../track/startSpot';
import { PRACTICE_KEY } from './settle';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH } from '../lib/types';
import type { Match, Team, TeamKey, Tournament } from '../track/types';

const team = (id: string, name: string, players: string[]): Team => ({ id, name, players: players.map((n, i) => ({ id: id + i, number: String(i * 11 + (id === 'pl-a' ? 3 : 5)), name: n })) });

/** How much each scout sees of each half of the field (top, bottom), how often they slip, and what they do wrong. */
const SCOUTS: Array<{ name: string; sees: [number, number]; slips: number; mixes?: true; late?: true; misses?: number; only?: number }> = [
  { name: 'Sam', sees: [0.95, 0.4], slips: 0.03 },
  { name: 'Alex', sees: [0.4, 0.95], slips: 0.03 },
  { name: 'Riley', sees: [0.7, 0.7], slips: 0.06, misses: 4 },
  { name: 'Kim', sees: [0.75, 0.75], slips: 0.02, mixes: true },
  { name: 'Lee', sees: [0.5, 0.5], slips: 0.08, late: true },
  { name: 'Jo', sees: [0.4, 0.4], slips: 0.1, only: 1 },
];
const POINTS = 10;

export function practiceLogs(layout: Layout, library: BunkerType[]): { copies: Match[]; tour: Tournament } {
  // The same numbers every time, so it's the same game every time.
  let seed = 20;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tour: Tournament = { id: PRACTICE_KEY, name: 'Practice', teams: [team('pl-a', 'Red', ['Ash', 'Bo', 'Cal', 'Dev', 'Eli']), team('pl-b', 'Blue', ['Finn', 'Gus', 'Hal', 'Ike', 'Jay'])], layoutId: layout.id, createdAt: 0, updatedAt: 0 };
  // Spots on the left half, front to back. The right half's are the same ones, mirrored.
  const spots = fieldOn(layout, library).spots.filter((s) => s.x > 12 && s.x < 68).sort((a, b) => a.y - b.y);
  const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
  /** Each player's own part of the field, so they go to much the same places, as real players do. */
  const lane = (k: number) => {
    const part = spots.slice(Math.floor((k * spots.length) / 5), Math.floor(((k + 1) * spots.length) / 5));
    return part.length ? part : spots;
  };
  const usual = Array.from({ length: 10 }, (_, k) => pick(lane(k % 5).filter((s) => s.x < 50).concat(lane(k % 5)[0])));
  const truth = Array.from({ length: POINTS }, (_, i) => ({
    at: i * 240_000,
    length: 70_000 + rnd() * 60_000,
    winner: (rnd() < 0.55 ? 'A' : 'B') as TeamKey,
    men: usual.map((u, k) => {
      const go = [{ s: rnd() < 0.7 ? u : pick(lane(k % 5)), t: 0 }];
      if (rnd() < 0.4) {
        const next = lane(k % 5).filter((s) => s !== go[0].s && s.x > go[0].s.x);
        if (next.length) go.push({ s: pick(next), t: 20_000 + rnd() * 25_000 });
      }
      return { go, out: rnd() < 0.45 ? 48_000 + rnd() * 20_000 : undefined };
    }),
  }));
  // Kim calls these two by each other's name.
  const [m1, m2] = [usual[0], usual[1]];
  const mixed = (s: (typeof spots)[number]) => (s === m1 ? m2 : s === m2 ? m1 : s);
  const lineup = (t: TeamKey) => tour.teams[t === 'A' ? 0 : 1].players.map((p) => p.id);
  let n = 0;
  const id = () => 'pl' + n++;
  const begin = Date.UTC(2026, 11, 28, 18);

  const copies = SCOUTS.map((who, k): Match => {
    const points = truth.flatMap((p, i): Own[] => {
      if (who.misses === i || i >= (who.only ?? POINTS)) return [];
      const sideA = i % 2 ? 'right' : 'left';
      const lag = rnd() * 3000;
      let own: Own = { id: id(), sideA, lineupA: lineup('A'), lineupB: lineup('B'), events: [], beats: [1, 0, 0], started: true, done: true, winner: p.winner, steps: {}, clock: { '0:1': 0, end: p.length - lag }, began: begin + p.at + lag, ended: begin + p.at + p.length };
      p.men.forEach((m, j) => {
        const w = { team: (j < 5 ? 'A' : 'B') as TeamKey, player: (j < 5 ? own.lineupA : own.lineupB)[j % 5] };
        const right = (sideA === 'right') === (w.team === 'A');
        const sees = who.sees[j % 5 < 2 ? 0 : j % 5 > 2 ? 1 : rnd() < 0.5 ? 0 : 1];
        let from = startSpot(right ? 'right' : 'left', j % 5);
        m.go.forEach(({ s, t }, step) => {
          if (rnd() > sees || (who.late && !step && rnd() < 0.3)) return;
          const saw = rnd() < who.slips ? pick(lane(j % 5)) : who.mixes ? mixed(s) : s;
          const to: [number, number] = [right ? FIELD_LENGTH - saw.x + 1 : saw.x - 1, saw.y + rnd() - 0.5];
          own = setStep(putMove(own, w, (own.steps[`${w.team}:${w.player}`]?.length ?? 0) + 1, { path: [from, to], shots: [] }, id), w, undefined);
          const set = own.steps[`${w.team}:${w.player}`];
          if (set.length > 1) set[set.length - 1] = Math.round(t + rnd() * 3000 - lag);
          from = to;
        });
        if (m.out !== undefined && rnd() < sees) own.events.push({ id: id(), kind: 'out', phase: 1, beat: (own.steps[`${w.team}:${w.player}`]?.length ?? 0) + 1, ...w, x: from[0], y: from[1], t: Math.round(m.out + rnd() * 3000 - lag) });
      });
      return [own];
    });
    return { id: PRACTICE_KEY + k, key: PRACTICE_KEY, tournamentId: tour.id, layoutId: layout.id, teamA: 'pl-a', teamB: 'pl-b', pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, staffName: who.name, imported: k > 0, createdAt: k + 1, updatedAt: 0 };
  });
  return { copies, tour };
}
