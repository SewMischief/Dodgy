// Which team Stats opens on (review R5, Dec 16): ours only when we're in the games it counts. Before, it always
// opened on the Uprising, so an event where we only scouted other teams read "0 matches · 0 team-points counted".
import type { Match, Tournament } from './types';

export function startTeam(tour: Tournament | undefined, matches: Pick<Match, 'tournamentId' | 'teamA' | 'teamB'>[], startMatch?: Pick<Match, 'teamA' | 'teamB'>): string {
  const ours = tour?.teams.find((t) => t.ours)?.id;
  if (!ours || !tour) return '';
  const has = (m: Pick<Match, 'teamA' | 'teamB'>) => m.teamA === ours || m.teamB === ours;
  if (startMatch) return has(startMatch) ? ours : '';
  return matches.some((m) => m.tournamentId === tour.id && has(m)) ? ours : '';
}
