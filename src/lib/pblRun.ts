// Merging two Library teams or two people who share a PBLeagues number (Plan B step 5), with an undo.
// Nothing merges by itself: you see both side by side and say. A copy of everything a merge touches is kept
// first, so Your profile › Undo a data move can put the last merge back.
import { del, entries, get, set } from 'idb-keyval';
import type { LibraryTeam } from '../library/types';
import type { Tournament } from '../track/types';
import type { TeamFile } from '../track/teams';
import { apartKey, mergePlayers, mergeTeams, type MergeData } from './pbl';

const K_TOURS = 'track:tournaments';
const K_TEAMS = 'library:teams';
const FILE = 'track:teamfile:';
export const K_APART = 'library:pbl-apart';
export const K_LAST_MERGE = 'backup:last-merge';

interface LastMerge {
  at: number;
  /** "NY Xtreme and New York Xtreme". */
  what: string;
  library: LibraryTeam[];
  tours: Tournament[];
  files: Record<string, TeamFile>;
}

async function mergeData(): Promise<MergeData> {
  const files: Record<string, TeamFile> = {};
  for (const [k, v] of await entries()) if (typeof k === 'string' && k.startsWith(FILE)) files[k.slice(FILE.length)] = v as TeamFile;
  return { library: ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [], tours: ((await get(K_TOURS)) as Tournament[] | undefined) ?? [], files };
}

/** Pairs said to be two different teams or people. */
export const loadApart = async () => ((await get(K_APART)) as string[] | undefined) ?? [];
export async function keepApart(a: string, b: string): Promise<void> {
  const all = await loadApart();
  if (!all.includes(apartKey(a, b))) await set(K_APART, [...all, apartKey(a, b)]);
}

/** Merges two teams (by Library id) or two people (by Dodgy player ID) into the first one. */
export async function merge(kind: 'team' | 'player', keep: string, drop: string, what: string): Promise<void> {
  const d = await mergeData();
  const out = kind === 'team' ? mergeTeams(d, keep, drop) : mergePlayers(d, keep, drop);
  await set(K_LAST_MERGE, { at: Date.now(), what, ...d } satisfies LastMerge);
  await set(K_TEAMS, out.library);
  await set(K_TOURS, out.tours);
  for (const [k, f] of Object.entries(out.files)) if (f !== d.files[k]) await set(FILE + k, f);
  for (const k of out.drop) await del(FILE + k);
}

export async function lastMerge(): Promise<{ at: number; what: string } | undefined> {
  const m = (await get(K_LAST_MERGE)) as LastMerge | undefined;
  return m && { at: m.at, what: m.what };
}

/** Puts the Library, tournaments, and team pages back as they were before the last merge. */
export async function undoMerge(): Promise<void> {
  const m = (await get(K_LAST_MERGE)) as LastMerge | undefined;
  if (!m) return;
  await set(K_TEAMS, m.library);
  await set(K_TOURS, m.tours);
  const now = await mergeData();
  for (const k of Object.keys(now.files)) if (!(k in m.files)) await del(FILE + k);
  for (const [k, f] of Object.entries(m.files)) if (JSON.stringify(f) !== JSON.stringify(now.files[k])) await set(FILE + k, f);
  await del(K_LAST_MERGE);
}
