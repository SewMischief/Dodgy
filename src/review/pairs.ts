// Review: two games with the same two teams, which may be one that each scout named in their own way. Pure.
import type { Combined } from '../track/merge';
import { mayBeSame } from '../track/sameGame.ts';
import { scheduledMatch } from '../track/matchList.ts';
import type { Tournament } from '../track/types';

export interface Pair {
  games: [Combined, Combined];
  /** Nothing says which it is, so it's asked. The others can still be joined by hand. */
  ask: boolean;
}

export function pairsOf(combined: Combined[], tour: Tournament): Pair[] {
  const scheduled = new Set((tour.games ?? []).map((g) => scheduledMatch(tour, g).key));
  const here = combined.filter((c) => c.match.tournamentId === tour.id);
  const teams = (c: Combined) => [c.match.teamA, c.match.teamB].sort().join();
  return here.flatMap((a, i) => here.slice(i + 1).filter((b) => teams(a) === teams(b)).map((b): Pair => ({ games: [a, b], ask: mayBeSame(a.copies, b.copies, (key) => scheduled.has(key)) })));
}
