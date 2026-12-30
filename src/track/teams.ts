import { del, get, set } from 'idb-keyval';
import { norm } from '../lib/names';
import { joinFiles } from '../lib/pbl';
import type { Match, Player, Team, Tournament } from './types';
import type { TeamColors } from './colors';
import { computeStats, type HeatPt, type PlayerRow } from './stats';
import { forget, keep, saving, waitingFor } from './unsaved';

/**
 * Stats › Teams. A team is matched across tournaments by its name, so notes written about "NY Xtreme" at one event
 * are still there the next time we play them. Everything stays on this iPad (IndexedDB), like the rest of tracking.
 */

export interface TeamNote {
  id: string;
  text: string;
  at: number;
  /** Staff name of whoever wrote it, when known. */
  by?: string;
  /** Just for whoever wrote it: never goes in anything that's shared. */
  mine?: boolean;
}

export interface TeamFile {
  key: string;
  /** The short "how we beat them" box at the top of the page. */
  plan?: string;
  /** Team logo or photo (small data URL), added in Build. */
  photo?: string;
  /** Team colors picked on the team page; the 2D player icons use them. */
  colors?: TeamColors;
  notes: TeamNote[];
  /** Notes on single players, by player name (lowercased) so they carry across tournaments. */
  players?: Record<string, { notes: TeamNote[] }>;
  updatedAt: number;
}

const fileKey = (key: string) => `track:teamfile:${key}`;

/** Where a team's page and notes live: its permanent ID once it has one (Plan B step 4), else its name. */
export const teamKey = (t: { name: string; lib?: string }) => (t.lib ? 'id:' + t.lib : norm(t.name));
/** Where a player's notes live: their permanent ID once they have one, else their name. */
export const playerKey = (p: { name: string; pid?: string }) => (p.pid ? 'id:' + p.pid : norm(p.name));
/** A player by key, or by name (older links and saved places still use names). */
export const findPlayer = <P extends { name: string; pid?: string }>(list: P[], key: string) => list.find((p) => playerKey(p) === key) ?? list.find((p) => norm(p.name) === key);

/** A player's name from any roster the team has had. Before permanent IDs, the key is the name. */
export const pastName = (e: TeamEntry | undefined, key: string) =>
  findPlayer(e?.seen.flatMap((s) => s.team.players) ?? [], key)?.name ?? (key.startsWith('id:') ? 'A player' : key.replace(/(^|\s)\S/g, (c) => c.toUpperCase()));

export async function loadTeamFile(key: string): Promise<TeamFile> {
  return waitingFor<TeamFile>(fileKey(key)) ?? ((await get(fileKey(key))) as TeamFile | undefined) ?? { key, notes: [], updatedAt: 0 };
}

export const saveTeamFile = (f: TeamFile): Promise<void> => saving(fileKey(f.key), set(fileKey(f.key), { ...f, updatedAt: Date.now() }));
/** Saves what's typed on a team's page. On a device that's out of room it waits (unsaved.ts). Says whether it's in. */
export function keepTeamFile(f: TeamFile): Promise<boolean> {
  const now = { ...f, updatedAt: Date.now() };
  return keep(fileKey(f.key), now, { [fileKey(f.key)]: now });
}

export interface TeamGameRow {
  tour: string;
  tourId: string;
  /** Where the game sits in tour.games, and whether this team is side "a". */
  index: number;
  mine: boolean;
  round: string;
  opponent: string;
  opponentKey: string;
  us: number;
  them: number;
  result: 'win' | 'loss' | 'tie';
  /** Played against our own team. */
  vsUs: boolean;
}

/** Moves a team's notes, if it has any, when it gets a new name or is linked to the Library. */
export async function moveTeamFile(from: string, to: string): Promise<void> {
  const f = await loadTeamFile(from);
  if (from === to || !f.updatedAt) return;
  const old = await loadTeamFile(to);
  await saveTeamFile(joinFiles(to, f, old));
  forget(fileKey(from));
  await del(fileKey(from));
}

export interface TeamEntry {
  key: string;
  name: string;
  ours: boolean;
  home?: string;
  /** Newest tournament first. */
  seen: Array<{ tour: Tournament; team: Team }>;
  games: TeamGameRow[];
  /** Matches tracked in Dodgy with this team in them. */
  tracked: Match[];
}

/** Every team across every tournament, one entry per team name. */
export function teamDirectory(tours: Tournament[], matches: Match[]): TeamEntry[] {
  const byKey = new Map<string, TeamEntry>();
  const sorted = [...tours].sort((a, b) => b.createdAt - a.createdAt);
  for (const tour of sorted) {
    const tName = (id: string) => tour.teams.find((t) => t.id === id);
    for (const team of tour.teams) {
      if (!team.name.trim()) continue;
      const key = teamKey(team);
      let e = byKey.get(key);
      if (!e) {
        e = { key, name: team.name.trim(), ours: false, seen: [], games: [], tracked: [] };
        byKey.set(key, e);
      }
      e.ours ||= !!team.ours;
      e.home ||= team.home;
      e.seen.push({ tour, team });
      (tour.games ?? []).forEach((g, index) => {
        if (g.upcoming || (g.a !== team.id && g.b !== team.id)) return;
        const mine = g.a === team.id;
        const opp = tName(mine ? g.b : g.a);
        const us = mine ? g.sa : g.sb;
        const them = mine ? g.sb : g.sa;
        e.games.push({
          tour: tour.name,
          tourId: tour.id,
          index,
          mine,
          round: g.round,
          opponent: opp?.name ?? 'Unknown team',
          opponentKey: opp ? teamKey(opp) : '',
          us,
          them,
          result: us > them ? 'win' : us < them ? 'loss' : 'tie',
          vsUs: !!opp?.ours,
        });
      });
      for (const m of matches) if (m.tournamentId === tour.id && (m.teamA === team.id || m.teamB === team.id)) e.tracked.push(m);
    }
  }
  return [...byKey.values()].sort((a, b) => Number(b.ours) - Number(a.ours) || a.name.localeCompare(b.name));
}

/** A team by key, or by name (older links and saved places still use names). */
export function findTeam(dir: TeamEntry[], key: string): TeamEntry | undefined {
  return dir.find((e) => e.key === key) ?? dir.find((e) => norm(e.name) === key);
}

export function recordOf(games: TeamGameRow[]): string {
  const n = (r: TeamGameRow['result']) => games.filter((g) => g.result === r).length;
  const t = n('tie');
  return `${n('win')}-${n('loss')}${t ? '-' + t : ''}`;
}

/** Newest roster we have for the team (the most recent tournament that lists players). */
export function latestRoster(e: TeamEntry): Player[] {
  return e.seen.find((s) => s.team.players.length)?.team.players ?? [];
}

/** Every tracked match this player was in, added up (matched by permanent ID, or by name before IDs). */
/** A player's scouting from the matches we tracked: their totals, and where they go off the break and get shot. */
export interface PlayerScout {
  row?: PlayerRow;
  breakout: HeatPt[];
  shotAt: HeatPt[];
  /** The newest tracked tournament's layout, to draw the heat maps on. */
  layoutId?: string;
}

export function playerScout(e: TeamEntry, key: string): PlayerScout {
  const out: PlayerScout = { breakout: [], shotAt: [] };
  for (const m of e.tracked) {
    const seen = e.seen.find((s) => s.tour.id === m.tournamentId);
    const pl = seen && findPlayer(seen.team.players, key);
    if (!seen || !pl) continue;
    const st = computeStats([{ match: m, tour: seen.tour }], { teamId: seen.team.id, playerId: pl.id });
    out.breakout.push(...st.heat.breakout);
    out.shotAt.push(...st.heat.shotAt);
    out.layoutId ??= seen.tour.layoutId ?? m.layoutId;
    const r = st.players.find((x) => x.playerId === pl.id);
    if (!r) continue;
    if (!out.row) out.row = { ...r };
    else for (const k of ['played', 'games', 'teamPoints', 'kills', 'deaths', 'survived', 'died', 'beatsLived', 'beatPoints', 'secsLived', 'timedPoints', 'survivedBreakout', 'penalties'] as const) out.row[k] += r[k];
  }
  return out;
}
