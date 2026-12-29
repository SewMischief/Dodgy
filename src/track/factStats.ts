// Totals of the small things scouts call out: over the top, soup, ref checks, and routes (Goldy, Dec 29). Only what was
// said is counted, so no entry means "not said", never "didn't happen".
import { teamSide } from './logic';
import { type Ctx, type Filter, teamIdOf } from './stats';
import type { Fact, TeamKey } from './types';
import { isUnknown } from './unknown';

export interface Count {
  label: string;
  value: number;
}
export interface FactTotal {
  n: number;
  players: Count[];
  teams: Count[];
  /** Where they were, as their own team counts bunkers ("their snake 1" = on the other half). */
  places: Count[];
  /** How many had no known spot. */
  nowhere: number;
}

/** `placeOf` names the bunker at a spot in a game. */
export function countFacts(list: Ctx[], f: Filter, placeOf: (c: Ctx, x: number, y: number) => string | undefined): Partial<Record<Fact, FactTotal>> {
  const all = new Map<Fact, { n: number; nowhere: number; by: Record<'players' | 'teams' | 'places', Map<string, Count>> }>();
  for (const c of list) {
    const { match: m, tour } = c;
    for (const p of m.points) {
      if (!p.done || !p.started) continue;
      for (const e of p.events) {
        const opp: TeamKey = e.team === 'A' ? 'B' : 'A';
        const side = teamSide(p, e.team);
        const id = teamIdOf(m, e.team);
        if (!e.fact || (f.teamId && id !== f.teamId) || (f.opponentId && teamIdOf(m, opp) !== f.opponentId) || (f.playerId && e.player !== f.playerId) || (f.phase !== undefined && e.phase !== f.phase) || (f.side && side !== f.side)) continue;
        const t = all.get(e.fact) ?? { n: 0, nowhere: 0, by: { players: new Map(), teams: new Map(), places: new Map() } };
        all.set(e.fact, t);
        t.n++;
        const add = (to: keyof typeof t.by, key: string, label: string) => t.by[to].set(key, { label, value: (t.by[to].get(key)?.value ?? 0) + 1 });
        const team = tour?.teams.find((x) => x.id === id);
        add('teams', id, team?.name ?? 'Unknown team');
        if (!isUnknown(e.player)) add('players', id + ':' + e.player, team?.players.find((x) => x.id === e.player)?.name ?? 'Unknown');
        const place = e.spotUnknown ? undefined : placeOf(c, e.x, e.y);
        if (!place) t.nowhere++;
        else {
          const far = side === 'left' ? e.x > 78 : e.x < 72;
          const label = (far ? 'Their ' + place : place[0].toUpperCase() + place.slice(1)).replace(/\bdorito\b/, 'Dorito');
          add('places', label, label);
        }
      }
    }
  }
  const ranked = (m: Map<string, Count>) => [...m.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  return Object.fromEntries([...all].map(([k, t]) => [k, { n: t.n, nowhere: t.nowhere, players: ranked(t.by.players), teams: ranked(t.by.teams), places: ranked(t.by.places) }]));
}
