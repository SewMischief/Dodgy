// Review › Games (Plan B step 7): one event's tracked games, newest first, with each game's score, the copies that
// were combined, what's still to settle, and how many notes it has.
import type { Combined } from '../track/merge';
import type { Tournament } from '../track/types';

export interface GameRow {
  key: string;
  /** The copy to open in Replay. */
  matchId: string;
  /** True when the Uprising played this game. Games between two other teams (scouting) are never our wins or losses. */
  ours: boolean;
  /** Our opponent in our games; for other teams' games, team A's name. */
  opponent: string;
  /** Team B's name in other teams' games (empty in ours). */
  other: string;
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
      const mine = !!ours && (m.teamA === ours || m.teamB === ours);
      const weA = m.teamB !== ours;
      const a = m.points.filter((p) => p.winner === 'A').length;
      const b = m.points.filter((p) => p.winner === 'B').length;
      // Other teams' games read as team A v team B, left to right.
      const [us, them] = !mine || weA ? [a, b] : [b, a];
      return {
        key: c.key,
        matchId: m.id,
        ours: mine,
        opponent: name(!mine || weA ? (mine ? m.teamB : m.teamA) : m.teamA),
        other: mine ? '' : name(m.teamB),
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

/** Our record from the games we tracked and played in: "3–1". Other teams' games never count. */
export const record = (rows: GameRow[]) => {
  const mine = rows.filter((r) => r.ours);
  return `${mine.filter((r) => r.result === 'win').length}–${mine.filter((r) => r.result === 'loss').length}`;
};
