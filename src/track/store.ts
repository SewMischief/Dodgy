import { del, get, set } from 'idb-keyval';
import type { Breakout, Match, Tournament, TrackPrefs } from './types';

// Everything stays on this device (IndexedDB) so tracking works with no signal.
const K_TOURS = 'track:tournaments';
const K_MATCH_INDEX = 'track:matches';
const K_PREFS = 'track:prefs';
const matchKey = (id: string) => `track:match:${id}`;
const breakoutKey = (layoutId: string) => `track:breakouts:${layoutId}`;

export interface MatchSummary {
  id: string;
  key: string;
  tournamentId: string;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  points: number;
  staff?: string;
  imported?: boolean;
  updatedAt: number;
  sharedAt?: number;
  createdAt: number;
}

export async function loadTournaments(): Promise<Tournament[]> {
  const t = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  return [...t].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveTournament(t: Tournament): Promise<void> {
  const all = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  await set(K_TOURS, [...all.filter((x) => x.id !== t.id), t]);
}

export async function deleteTournament(id: string): Promise<void> {
  const all = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  await set(K_TOURS, all.filter((x) => x.id !== id));
}

export function summarize(m: Match): MatchSummary {
  let a = 0;
  let b = 0;
  for (const p of m.points) {
    if (p.winner === 'A') a++;
    if (p.winner === 'B') b++;
  }
  return {
    id: m.id,
    key: m.key,
    tournamentId: m.tournamentId,
    teamA: m.teamA,
    teamB: m.teamB,
    scoreA: a,
    scoreB: b,
    points: m.points.filter((p) => p.done).length,
    staff: m.staff,
    imported: m.imported,
    updatedAt: m.updatedAt,
    sharedAt: m.sharedAt,
    createdAt: m.createdAt,
  };
}

export async function listMatches(): Promise<MatchSummary[]> {
  const idx = ((await get(K_MATCH_INDEX)) as MatchSummary[] | undefined) ?? [];
  return [...idx].sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadMatch(id: string): Promise<Match | undefined> {
  return (await get(matchKey(id))) as Match | undefined;
}

export async function loadMatches(ids: string[]): Promise<Match[]> {
  const out: Match[] = [];
  for (const id of ids) {
    const m = await loadMatch(id);
    if (m) out.push(m);
  }
  return out;
}

export async function saveMatch(m: Match): Promise<void> {
  await set(matchKey(m.id), m);
  const idx = ((await get(K_MATCH_INDEX)) as MatchSummary[] | undefined) ?? [];
  await set(K_MATCH_INDEX, [...idx.filter((s) => s.id !== m.id), summarize(m)]);
}

export async function deleteMatch(id: string): Promise<void> {
  await del(matchKey(id));
  const idx = ((await get(K_MATCH_INDEX)) as MatchSummary[] | undefined) ?? [];
  await set(K_MATCH_INDEX, idx.filter((s) => s.id !== id));
}

export async function loadBreakouts(layoutId: string): Promise<Breakout[]> {
  return ((await get(breakoutKey(layoutId))) as Breakout[] | undefined) ?? [];
}

export async function saveBreakouts(layoutId: string, list: Breakout[]): Promise<void> {
  await set(breakoutKey(layoutId), list);
}

export async function loadPrefs(): Promise<TrackPrefs> {
  return ((await get(K_PREFS)) as TrackPrefs | undefined) ?? { staff: [] };
}

export async function savePrefs(p: TrackPrefs): Promise<void> {
  await set(K_PREFS, p);
}
