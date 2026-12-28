// Review › Games (Plan B step 7): one event's tracked games, newest first, with each game's score, the copies that
// were combined, what's still to settle, and how many notes it has.
import type { Combined } from '../track/merge';
import type { Tournament } from '../track/types';
import { toSettle } from './settle.ts';

export interface GameRow {
  key: string;
  /** The copy to open in Replay. */
  matchId: string;
  /** True when the Uprising played this game. Games between two other teams (scouting) are never our wins or losses. */
  ours: boolean;
  /** Team ids, in the score's order: us first in our games, else team A first. */
  teams: [string, string];
  /** The match's name, which can say its round. */
  label: string;
  us: number;
  them: number;
  points: number;
  copies: number;
  toSettle: number;
  notes: number;
  at: number;
}

export function gameRows(combined: Combined[], tour: Tournament, notesByMatch: Map<string, number>): GameRow[] {
  const ours = tour.teams.find((t) => t.ours)?.id;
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
        teams: !mine || weA ? [m.teamA, m.teamB] : [m.teamB, m.teamA],
        label: m.label ?? '',
        us,
        them,
        points: m.points.length,
        copies: c.copies.length,
        toSettle: toSettle(c).length,
        notes: c.copies.reduce((s, x) => s + (notesByMatch.get(x.id) ?? 0), 0),
        at: m.createdAt,
      } satisfies GameRow;
    })
    .sort((x, y) => y.at - x.at);
}
