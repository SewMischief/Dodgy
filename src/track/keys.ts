// Small pure helpers with no app imports, so node tests can load them (see matchList.test.ts).
import type { Bracket, Game } from './types.ts';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SUNDAY_ROUNDS = ['Round of 16', 'Ocho-finals', 'Quarterfinals', 'Semifinals', 'Third place', 'Final'];

/** The key every staff copy of one match shares: tournament + team pair + match name. */
export function matchKey(tournamentId: string, teamA: string, teamB: string, label?: string): string {
  const pair = [teamA, teamB].sort().join('-');
  return `${tournamentId}:${pair}:${(label || '').trim().toLowerCase()}`;
}

const dayOf = (g: Game) => (g.day ? DAYS.findIndex((x) => g.day!.startsWith(x)) : -1);
/** Minutes into its day, if it has a time. */
function minuteOf(g: Game): number | undefined {
  const m = g.time?.match(/(\d{1,2}):(\d{2})\s*([AP])M/i);
  return m ? (Number(m[1]) % 12) * 60 + Number(m[2]) + (m[3].toUpperCase() === 'P' ? 720 : 0) : undefined;
}

/** The schedule's first day: the one after the longest stretch with no games, so Monday comes last in Friday to Monday. */
function firstDay(games: Game[]): number {
  const days = [...new Set(games.map(dayOf).filter((d) => d >= 0))].sort((a, b) => a - b);
  let first = days[0] ?? 0;
  let most = 0;
  days.forEach((d, i) => {
    const off = (d - days.at(i - 1)! + 7) % 7;
    if (off > most) [first, most] = [d, off];
  });
  return first;
}

/** A sort for a tournament's games: by day, then time. Games with no day go last. */
export function byWhen(games: Game[]): (a: Game, b: Game) => number {
  const first = firstDay(games);
  const at = (g: Game) => (dayOf(g) < 0 ? 9 : (dayOf(g) - first + 7) % 7) * 2000 + (minuteOf(g) ?? 0);
  return (a, b) => at(a) - at(b);
}

/** Games run late, so one is over only an hour after its time. */
const LATE = 60;
/**
 * The games whose time has come and gone. The schedule only has days of the week, so it takes the event's first day
 * (`start`, like 2026-11-15). Without it, none are.
 */
export function gone(games: Game[], start: string | undefined, now: number): (g: Game) => boolean {
  const [y, m, d] = (start ?? '').split('-').map(Number);
  if (!y || !m || !d) return () => false;
  const first = firstDay(games);
  const from = (new Date(y, m - 1, d).getDay() + 6) % 7;
  // Some games can be the day before the event's own first day.
  const lead = ((first - from + 8) % 7) - 1;
  return (g) => {
    if (dayOf(g) < 0) return false;
    const min = minuteOf(g);
    return new Date(y, m - 1, d + lead + ((dayOf(g) - first + 7) % 7), 0, min === undefined ? 24 * 60 : min + LATE).getTime() < now;
  };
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
