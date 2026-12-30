// Stats › All tournaments: each event has ids of its own for the same team and players. Here they all get one, so a
// season adds up. Each event keeps its own roster, so nobody is counted as missing a game they weren't at.
import { NAMED, idsHere, withIds, type Ids } from './io.ts';
import { offIn, putBack } from './takenOff.ts';
import type { Match, Team, Tournament } from './types.ts';

export interface Season {
  /** Every team once, with everyone who played for it. */
  teams: Team[];
  /** The tournaments and their games, with the season's ids. */
  tours: Tournament[];
  match: (m: Match) => Match;
}

/** `tours`: as they're saved. Whoever was taken off one since but is in one of these `games` is the season's too. */
export function seasonOf(tours: Tournament[], library: Array<{ id: string; name: string }>, games: Match[]): Season {
  const [teams, past]: Team[][] = [[], []];
  const add = (to: Team[], from: Team[]) => {
    for (const tm of from) {
      const have = to.find((x) => x.id === tm.id);
      if (!have) to.push({ ...tm, players: [...tm.players] });
      else {
        have.ours ||= tm.ours;
        have.players.push(...tm.players.filter((p) => !have.players.some((q) => q.id === p.id)));
      }
    }
  };
  const all: Tournament = { id: 'season', name: '', teams, past, createdAt: 0, updatedAt: 0 };
  const idsOf = new Map<string, Ids>();
  const out = tours.map((t) => {
    const off = offIn(t, games);
    const ids = new Map(idsHere({ ...t, past: off }, all, library, NAMED));
    // Only its teams and players are the season's: a game still says which tournament it's from.
    ids.delete(t.id);
    idsOf.set(t.id, ids);
    const mine = { ...withIds(t, ids), past: withIds(off, ids) };
    add(teams, mine.teams);
    add(past, mine.past);
    return putBack(mine);
  });
  const done = new WeakMap<Match, Match>();
  const match = (m: Match) => {
    const have = done.get(m) ?? withIds(m, idsOf.get(m.tournamentId) ?? new Map());
    done.set(m, have);
    return have;
  };
  return { teams: putBack(all).teams, tours: out, match };
}
