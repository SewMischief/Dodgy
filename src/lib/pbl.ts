// PBLeagues numbers as a searchable label (Plan B step 5). The Dodgy ID never changes; the number is only a label.
// A player's PBLeagues number is 5 digits for the account plus 4 more they pick themselves. Only the first 5 are
// ever kept: the last 4 are private, so they're dropped as they're typed and never stored or shown.
import { norm } from './names.ts';
import type { LibraryTeam } from '../library/types';
import type { Player, Tournament } from '../track/types';
import type { TeamFile, TeamNote } from '../track/teams';

export type PblKind = 'team' | 'player';
export const PLAYER_DIGITS = 5;

/** Digits only. A player's number stops at its first 5 digits, so "12345-6789" keeps "12345". */
export function cleanPbl(text: string, kind: PblKind): string | undefined {
  const d = text.replace(/\D/g, '').slice(0, kind === 'player' ? PLAYER_DIGITS : 12);
  return d || undefined;
}

/** True when a player's number is the full 5 digits. */
export const pblDone = (pbl: string | undefined, kind: PblKind) => !!pbl && (kind === 'team' || pbl.length === PLAYER_DIGITS);

/** Searching for a PBLeagues number: any of its digits typed so far, from the start. */
export function pblMatch(pbl: string | undefined, q: string): boolean {
  const d = q.replace(/\D/g, '');
  return !!pbl && d.length >= 2 && d.length === q.replace(/[\s#-]/g, '').length && pbl.startsWith(d.slice(0, pbl.length));
}

/** A pair that was said to be two different teams or people, so it isn't asked about again. */
export const apartKey = (a: string, b: string) => [a, b].sort().join('|');

export interface PlayerAt {
  team: LibraryTeam;
  player: Player;
  former: boolean;
}

const peopleOf = (t: LibraryTeam): PlayerAt[] => [...t.players.map((player) => ({ team: t, player, former: false })), ...(t.former ?? []).map((player) => ({ team: t, player, former: true }))];
const pidOf = (p: Player) => p.pid ?? p.id;

/** Other Library teams with the same PBLeagues number as this one, leaving out pairs already said to be apart. */
export function sameTeams(library: LibraryTeam[], team: LibraryTeam, apart: string[] = []): LibraryTeam[] {
  if (!team.pbl) return [];
  return library.filter((t) => t.id !== team.id && t.pbl === team.pbl && !apart.includes(apartKey(t.id, team.id)));
}

/** For each numbered player on this team, the other people in the Library with the same number. */
export function samePlayers(library: LibraryTeam[], team: LibraryTeam, apart: string[] = []): Array<{ mine: PlayerAt; other: PlayerAt }> {
  const others = library.filter((t) => t.id !== team.id).flatMap(peopleOf);
  const mine = peopleOf(team);
  const out: Array<{ mine: PlayerAt; other: PlayerAt }> = [];
  const seen = new Set<string>();
  for (const m of mine) {
    if (!pblDone(m.player.pbl, 'player')) continue;
    for (const o of [...mine, ...others]) {
      const a = pidOf(m.player), b = pidOf(o.player);
      if (a === b || o.player.pbl !== m.player.pbl || apart.includes(apartKey(a, b)) || seen.has(apartKey(a, b))) continue;
      seen.add(apartKey(a, b));
      out.push({ mine: m, other: o });
    }
  }
  return out;
}

export interface MergeData {
  library: LibraryTeam[];
  tours: Tournament[];
  /** Team files by key (without the 'track:teamfile:' start). */
  files: Record<string, TeamFile>;
}

export interface MergeOut extends MergeData {
  /** Team files to delete. */
  drop: string[];
}

const byId = (notes: TeamNote[]) => [...new Map(notes.map((n) => [n.id, n])).values()].sort((a, b) => a.at - b.at);

/** Two team files as one: every note kept, the kept team's plan, photo, and colors first. */
export function joinFiles(key: string, keep: TeamFile | undefined, drop: TeamFile | undefined): TeamFile {
  const players: Record<string, { notes: TeamNote[] }> = { ...(keep?.players ?? {}) };
  for (const [k, v] of Object.entries(drop?.players ?? {})) players[k] = { notes: byId([...(players[k]?.notes ?? []), ...v.notes]) };
  const plan = [keep?.plan, drop?.plan].filter((x) => x?.trim()).join('\n\n') || undefined;
  return {
    key,
    plan,
    photo: keep?.photo ?? drop?.photo,
    colors: keep?.colors ?? drop?.colors,
    notes: byId([...(keep?.notes ?? []), ...(drop?.notes ?? [])]),
    players: Object.keys(players).length ? players : undefined,
    updatedAt: Math.max(keep?.updatedAt ?? 0, drop?.updatedAt ?? 0),
  };
}

const people = (a: string[] = [], b: string[] = []) => [...a, ...b.filter((n) => !a.some((x) => norm(x) === norm(n)))];

/**
 * Two Library teams that are one team (same PBLeagues number, and you said merge). The kept team keeps its name,
 * ID, and roster; the other's players it doesn't have become former players, so their notes and stats still line
 * up. Tournaments that used the other team now point at the kept one, and the two team pages become one.
 */
export function mergeTeams(d: MergeData, keepId: string, dropId: string): MergeOut {
  const keep = d.library.find((t) => t.id === keepId);
  const drop = d.library.find((t) => t.id === dropId);
  if (!keep || !drop || keepId === dropId) return { ...d, drop: [] };
  const has = new Set(peopleOf(keep).map((x) => pidOf(x.player)));
  const hasName = new Set(keep.players.map((p) => norm(p.name)));
  const former = [...(keep.former ?? [])];
  for (const { player } of peopleOf(drop)) {
    if (has.has(pidOf(player)) || hasName.has(norm(player.name))) continue;
    has.add(pidOf(player));
    former.push(player);
  }
  const merged: LibraryTeam = {
    ...keep,
    pbl: keep.pbl ?? drop.pbl,
    home: keep.home ?? drop.home,
    coaches: people(keep.coaches, drop.coaches),
    staff: people(keep.staff, drop.staff),
    former: former.length ? former : undefined,
  };
  const library = d.library.filter((t) => t.id !== dropId).map((t) => (t.id === keepId ? merged : t));
  const tours = d.tours.map((t) => (t.teams.some((x) => x.lib === dropId) ? { ...t, teams: t.teams.map((x) => (x.lib === dropId ? { ...x, lib: keepId } : x)) } : t));
  const kk = 'id:' + keepId, dk = 'id:' + dropId;
  const files = { ...d.files };
  if (files[dk]) {
    files[kk] = joinFiles(kk, files[kk], files[dk]);
    delete files[dk];
  }
  return { library, tours, files, drop: d.files[dk] ? [dk] : [] };
}

/**
 * Two people who are one person (same PBLeagues number, and you said merge): every roster spot and note that used
 * the other ID now uses the kept one. On one team, the kept spot stays and the other goes.
 */
export function mergePlayers(d: MergeData, keepPid: string, dropPid: string): MergeOut {
  if (keepPid === dropPid) return { ...d, drop: [] };
  const swap = (p: Player): Player => (pidOf(p) === dropPid ? { ...p, pid: keepPid } : p);
  const library = d.library.map((t) => {
    const isKeep = (p: Player) => pidOf(p) === keepPid;
    const hasKeep = t.players.some(isKeep);
    const players = t.players.filter((p) => !(hasKeep && pidOf(p) === dropPid)).map(swap);
    const inRoster = new Set(players.map(pidOf));
    const former = (t.former ?? []).map(swap).filter((p, i, a) => !inRoster.has(pidOf(p)) && a.findIndex((x) => pidOf(x) === pidOf(p)) === i);
    const changed = players.some((p, i) => p !== t.players[i]) || players.length !== t.players.length || former.length !== (t.former ?? []).length || former.some((p, i) => p !== t.former?.[i]);
    return changed ? { ...t, players, former: former.length ? former : undefined } : t;
  });
  const tours = d.tours.map((t) => (t.teams.some((x) => x.players.some((p) => p.pid === dropPid)) ? { ...t, teams: t.teams.map((x) => ({ ...x, players: x.players.map((p) => (p.pid === dropPid ? { ...p, pid: keepPid } : p)) })) } : t));
  const kk = 'id:' + keepPid, dk = 'id:' + dropPid;
  const files: Record<string, TeamFile> = {};
  for (const [k, f] of Object.entries(d.files)) {
    const old = f.players?.[dk];
    if (!old) {
      files[k] = f;
      continue;
    }
    const players = { ...f.players };
    delete players[dk];
    players[kk] = { notes: byId([...(players[kk]?.notes ?? []), ...old.notes]) };
    files[k] = { ...f, players };
  }
  return { library, tours, files, drop: [] };
}
