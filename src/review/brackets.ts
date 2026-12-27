// Review › Games by bracket (Goldy, Dec 26: "I'd like to see our games/bracket set apart for easy access. Then everyone
// else gets brackets too"). Joins the event's schedule and final scores to the games tracked in Dodgy. Pure, so it can be tested.
import type { Game, Tournament } from '../track/types';
import type { GameRow } from './games';
import { gameLabel } from '../track/liveGame.ts';
import { SUNDAY_ROUNDS, standings, whenKey, type Standing } from '../track/keys.ts';

/** One game on the page. Tracked ones have their row, and open in Replay. */
export interface GameLine {
  key: string;
  /** Our side first in our games, else as tracked, else as scheduled. */
  teams: [string, string];
  score: [number, number] | null;
  round: string;
  when: string;
  row?: GameRow;
  /** Two teams tracked again beyond their games on the schedule (a practice, a second set): shown, but not in our record. */
  extra?: true;
}

export interface GameGroup {
  name: string;
  /** Win-loss for a prelim bracket. A finals round has none. */
  teams: Standing[];
  lines: GameLine[];
}

export interface BracketView {
  /** Our own section: missing when we aren't in this event's division. */
  ours?: { teamId: string; record: string; lines: GameLine[]; bracket?: GameGroup };
  brackets: GameGroup[];
  finals: GameGroup[];
  /** Tracked games that aren't in the schedule. */
  other: GameLine[];
}

const isPrelim = (round: string) => /^(bracket |prelims$)/i.test(round);
const roundAt = (name: string) => SUNDAY_ROUNDS.indexOf(name) + 1 || 99;

/** Whether a tracked game's name says it's this round: "Quarterfinal (from the broadcast)", "Wild card, set 1". */
function namesRound(label: string, round: string) {
  const l = label.toLowerCase();
  return l.includes(round.toLowerCase().replace(/s$/, '')) || (/ocho/i.test(round) && l.includes('wild card'));
}

/** Of the games tracked for one scheduled game, the one that is it: named for it, else its round, else the most points. */
const pickRow = (g: Game, rows: GameRow[]) =>
  rows.find((r) => r.label === gameLabel(g)) ?? rows.find((r) => namesRound(r.label, g.round)) ?? rows.reduce((x, r) => (r.points > x.points ? r : x));

/** The scheduled game a tracked one is: the same two teams, and when they met more than once, the round in its name. */
function gameOf(row: GameRow, games: Game[]): Game | undefined {
  const met = games.filter((g) => row.teams.includes(g.a) && row.teams.includes(g.b));
  if (met.length < 2) return met[0];
  return met.find((g) => gameLabel(g) === row.label) ?? met.find((g) => namesRound(row.label, g.round));
}

export function bracketView(tour: Tournament, rows: GameRow[]): BracketView {
  const games = [...(tour.games ?? [])].sort((x, y) => whenKey(x) - whenKey(y));
  const us = tour.teams.find((t) => t.ours)?.id;
  const tracked = new Map<Game, GameRow[]>();
  const other: GameLine[] = [];
  const extra = (row: GameRow): GameLine => ({ key: row.key, teams: row.teams, score: [row.us, row.them], round: row.label, when: '', row, extra: true });
  for (const row of rows) {
    const g = gameOf(row, games);
    if (g) tracked.set(g, [...(tracked.get(g) ?? []), row]);
    else other.push({ key: row.key, teams: row.teams, score: [row.us, row.them], round: '', when: '', row });
  }
  const all = games.map((g, i): GameLine => {
    const rows = tracked.get(g);
    const row = rows && pickRow(g, rows);
    if (rows) other.push(...rows.filter((r) => r !== row).map(extra));
    const teams: [string, string] = row?.teams ?? (g.b === us ? [g.b, g.a] : [g.a, g.b]);
    const final: [number, number] = teams[0] === g.a ? [g.sa, g.sb] : [g.sb, g.sa];
    // The final score wins over ours: a tracked copy can be missing points.
    return { key: row?.key ?? `g${i}`, teams, score: !g.upcoming ? final : row ? [row.us, row.them] : null, round: g.round, when: [g.day, g.time, g.field].filter(Boolean).join(' · '), row };
  });
  const mine = (l: GameLine) => !!us && l.teams.includes(us);

  const prelims = (tour.brackets ?? []).filter((b) => b.kind === 'prelim');
  const placed = new Set<GameLine>();
  const brackets = prelims.map((b): GameGroup => {
    // A schedule can say only "Prelims": then the two teams' bracket is the game's.
    const lines = all.filter((l) => l.round === b.name || (l.round === 'Prelims' && l.teams.every((t) => b.teamIds.includes(t))));
    lines.forEach((l) => placed.add(l));
    return { name: b.name, teams: standings(b, games), lines };
  });
  const rest = [...new Set(all.filter((l) => !placed.has(l)).map((l) => l.round))].map((name): GameGroup => ({ name, teams: [], lines: all.filter((l) => !placed.has(l) && l.round === name) }));
  const finals = rest.filter((g) => !isPrelim(g.name)).sort((x, y) => roundAt(x.name) - roundAt(y.name));

  const ourLines = [...all.filter(mine), ...other.filter(mine)];
  const ourBracket = prelims.findIndex((b) => !!us && b.teamIds.includes(us));
  const done = ourLines.filter((l) => l.score && !l.extra);
  return {
    ours: us && (ourLines.length || ourBracket >= 0)
      ? {
          teamId: us,
          record: done.length ? `${done.filter((l) => l.score![0] > l.score![1]).length}–${done.filter((l) => l.score![0] < l.score![1]).length}` : '',
          lines: ourLines,
          bracket: ourBracket >= 0 ? { ...brackets[ourBracket], lines: brackets[ourBracket].lines.filter((l) => !mine(l)) } : undefined,
        }
      : undefined,
    brackets: [...brackets.filter((_, i) => i !== ourBracket), ...rest.filter((g) => isPrelim(g.name))],
    finals,
    other: other.filter((l) => !mine(l)),
  };
}
