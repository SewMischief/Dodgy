import type { Bracket, Game, Team, Tournament } from './types';
import { loadTournaments, saveTournament } from './store';
import { WC26_LAYOUT_ID, WC26_TOUR_ID } from './seedWorldCup2026';
import data from './data/worldcup2026.json';

/**
 * Test case: the 2026 NXL World Cup's top four X-Ball divisions (Pro, WNXL Pro, Semi-Pro, and D2),
 * read team by team from PBLeagues event 9322. Every game score the team pages showed is here.
 * Only Pro rosters are public; the other divisions' rosters sit behind a PBLeagues login, so those
 * teams have no players yet. Built from src/track/data/worldcup2026.json.
 */

interface Division {
  division: string;
  teams: Array<{ name: string; home: string }>;
  prelims: Record<string, string[]>;
  games: Array<{ round: string; a: string; b: string; sa: number; sb: number }>;
}

const EVENT = 'World Cup 2026';
const ROUNDS = ['Round of 16', 'Ocho-finals', 'Quarterfinals', 'Semifinals', '3rd place', 'Final'];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function gamesFor(d: Division, idOf: (name: string) => string | undefined): Game[] {
  const out: Game[] = [];
  for (const g of d.games) {
    const a = idOf(g.a);
    const b = idOf(g.b);
    if (a && b) out.push({ round: g.round, a, b, sa: g.sa, sb: g.sb });
  }
  return out;
}

function bracketsFor(prefix: string, d: Division, idOf: (name: string) => string | undefined): Bracket[] {
  const ids = (names: string[]) => names.map(idOf).filter((x): x is string => !!x);
  const prelim = Object.entries(d.prelims).map(([letter, names]): Bracket => ({ id: `${prefix}-b${letter}`, name: 'Bracket ' + letter, kind: 'prelim', teamIds: ids(names) }));
  const sunday = ROUNDS.filter((r) => d.games.some((g) => g.round === r)).map(
    (r): Bracket => ({ id: `${prefix}-${slug(r)}`, name: r, kind: 'sunday', teamIds: [...new Set(ids(d.games.filter((g) => g.round === r).flatMap((g) => [g.a, g.b])))] }),
  );
  return [...prelim, ...sunday];
}

function newDivision(d: Division, at: number): Tournament {
  const prefix = 'wc26-' + slug(d.division);
  const teams: Team[] = d.teams.map((t) => ({ id: `${prefix}-${slug(t.name)}`, name: t.name, home: t.home || undefined, players: [], coaches: [], staff: [] }));
  const idOf = (name: string) => teams.find((t) => t.name === name)?.id;
  return {
    id: prefix,
    name: EVENT,
    event: EVENT,
    division: d.division,
    layoutId: WC26_LAYOUT_ID,
    teams,
    brackets: bracketsFor(prefix, d, idOf),
    games: gamesFor(d, idOf),
    createdAt: at,
    updatedAt: at,
  };
}

/** Adds every division once, and puts the scores on the Pro tournament that's already there. */
export async function seedWorldCupDivisions(): Promise<void> {
  const divisions = data as Division[];
  const tours = await loadTournaments();
  const base = Date.now();
  const pro = tours.find((t) => t.id === WC26_TOUR_ID);
  const proData = divisions.find((d) => d.division === 'Pro X-Ball');
  if (pro && proData) {
    const idOf = (name: string) => pro.teams.find((t) => t.name === name)?.id;
    await saveTournament({ ...pro, event: EVENT, games: gamesFor(proData, idOf), updatedAt: base });
  }
  let i = 1;
  for (const d of divisions) {
    if (d.division === 'Pro X-Ball') continue;
    const t = newDivision(d, base - i++); // keeps the divisions in order
    if (!tours.some((x) => x.id === t.id)) await saveTournament(t);
  }
}
