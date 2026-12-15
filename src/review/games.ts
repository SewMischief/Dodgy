// Review › Games (Plan B step 7): one event's tracked games, newest first, with each game's score, the copies that
// were combined, what's still to settle, and how many notes it has.
import type { Combined } from '../track/merge';
import type { Tournament } from '../track/types';

export interface GameRow {
  key: string;
  /** The copy to open in Replay. */
  matchId: string;
  opponent: string;
  us: number;
  them: number;
  result: 'win' | 'loss' | 'tie';
  points: number;
  copies: number;
  toSettle: number;
  notes: number;
  at: number;
}

export function gameRows(combined: Combined[], tour: Tournament, notesByMatch: Map<string, number>): GameRow[] {
  const ours = tour.teams.find((t) => t.ours)?.id;
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? '?';
  return combined
    .filter((c) => c.match.tournamentId === tour.id)
    .map((c) => {
      const m = c.match;
      const weA = m.teamB !== ours;
      const a = m.points.filter((p) => p.winner === 'A').length;
      const b = m.points.filter((p) => p.winner === 'B').length;
      const [us, them] = weA ? [a, b] : [b, a];
      return {
        key: c.key,
        matchId: m.id,
        opponent: name(weA ? m.teamB : m.teamA),
        us,
        them,
        result: us > them ? 'win' : us < them ? 'loss' : 'tie',
        points: m.points.length,
        copies: c.copies.length,
        toSettle: c.conflicts.length,
        notes: c.copies.reduce((s, x) => s + (notesByMatch.get(x.id) ?? 0), 0),
        at: m.createdAt,
      } satisfies GameRow;
    })
    .sort((x, y) => y.at - x.at);
}

/** Our record from the games we tracked: "3–1". */
export const record = (rows: GameRow[]) => `${rows.filter((r) => r.result === 'win').length}–${rows.filter((r) => r.result === 'loss').length}`;
