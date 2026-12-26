// Small pure helpers with no app imports, so node tests can load them (see matchList.test.ts).
import type { Bracket, Game } from './types.ts';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SUNDAY_ROUNDS = ['Round of 16', 'Ocho-finals', 'Quarterfinals', 'Semifinals', 'Third place', 'Final'];

/** The key every staff copy of one match shares: tournament + team pair + match name. */
export function matchKey(tournamentId: string, teamA: string, teamB: string, label?: string): string {
  const pair = [teamA, teamB].sort().join('-');
  return `${tournamentId}:${pair}:${(label || '').trim().toLowerCase()}`;
}

/** Sort key for a scheduled game: day of the week, then time. Games with no day go last. */
export function whenKey(g: Game): number {
  const d = g.day ? DAYS.findIndex((x) => g.day!.startsWith(x)) : -1;
  const m = g.time?.match(/(\d{1,2}):(\d{2})\s*([AP])M/i);
  let min = 0;
  if (m) {
    min = (Number(m[1]) % 12) * 60 + Number(m[2]);
    if (m[3].toUpperCase() === 'P') min += 720;
  }
  return (d < 0 ? 9 : d) * 2000 + min;
}

export interface Standing {
  id: string;
  w: number;
  l: number;
}

/** A bracket's teams with their wins and losses in it, best first. */
export function standings(b: Bracket, games: Game[]): Standing[] {
  return b.teamIds
    .map((id) => {
      const s: Standing = { id, w: 0, l: 0 };
      for (const g of games) {
        if (g.upcoming || g.round !== b.name || (g.a !== id && g.b !== id)) continue;
        const diff = g.a === id ? g.sa - g.sb : g.sb - g.sa;
        if (diff > 0) s.w++;
        else if (diff < 0) s.l++;
      }
      return s;
    })
    .sort((x, y) => y.w - x.w || x.l - y.l);
}
