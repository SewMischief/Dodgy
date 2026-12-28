// "I don't know" players (Goldy, Dec 16): when the tracker can't recognize everyone on the field, each one they
// don't know is a blank stand-in for that point only (ids "?1", "?2", ...). A blank is never a real player id,
// so nothing a blank does is ever credited to, or blamed on, a named player. A blank can be named later.
import type { Point, TeamKey } from './types';

export const MAX_ON_FIELD = 5;

/** True for a blank "I don't know" stand-in. Real player ids never start with "?". */
export const isUnknown = (id: string) => id.startsWith('?');

/** The named players in a lineup, in order. */
export const namedIn = (ids: string[]) => ids.filter((x) => !isUnknown(x));

/** How many blanks a lineup has. */
export const unknownCount = (ids: string[]) => ids.filter(isUnknown).length;

/** A lineup with this many blanks after the named players: blanks keep their numbers ?1, ?2 ... */
export function withUnknowns(ids: string[], n: number, max = MAX_ON_FIELD): string[] {
  const named = namedIn(ids);
  const room = Math.max(0, Math.min(n, max - named.length));
  const keep = ids.filter(isUnknown).slice(0, room);
  const used = new Set(keep);
  for (let i = 1; keep.length < room; i++) if (!used.has('?' + i)) keep.push('?' + i), used.add('?' + i);
  return [...named, ...keep];
}

/** Tap a named player in the picker: in or out, never past the max (named plus blanks). */
export function togglePlayer(ids: string[], pid: string, max = MAX_ON_FIELD): string[] {
  if (ids.includes(pid)) return ids.filter((x) => x !== pid);
  if (ids.length < max) {
    const named = namedIn(ids);
    return [...named, pid, ...ids.filter(isUnknown)];
  }
  // Full: a named pick takes the place of a blank, if there is one.
  const blanks = ids.filter(isUnknown);
  if (!blanks.length) return ids;
  return [...namedIn(ids), pid, ...blanks.slice(0, -1)];
}

/** Name a blank later: every trace of that blank in this point becomes that player (lineup, events, credits, watch marks). */
export function nameUnknown(p: Point, team: TeamKey, blank: string, pid: string): Point {
  const ids = team === 'A' ? p.lineupA : p.lineupB;
  if (!isUnknown(blank) || !ids.includes(blank) || ids.includes(pid)) return p;
  const swap = (x: string) => (x === blank ? pid : x);
  const lineup = ids.map(swap);
  return {
    ...p,
    ...(team === 'A' ? { lineupA: lineup } : { lineupB: lineup }),
    events: p.events.map((e) => ({
      ...e,
      ...(e.team === team ? { player: swap(e.player), pulled: e.pulled?.map(swap) } : {}),
      ...(e.by && e.by.team === team ? { by: { ...e.by, player: swap(e.by.player) } } : {}),
    })),
    ...(p.steps ? { steps: Object.fromEntries(Object.entries(p.steps).map(([k, v]) => [k === `${team}:${blank}` ? `${team}:${pid}` : k, v])) } : {}),
    ...(p.watch ? { watch: p.watch.map((w) => (w.team === team && w.player ? { ...w, player: swap(w.player) } : w)) } : {}),
  };
}
