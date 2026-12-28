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

/** Someone's trace in a point: anything logged for them, or credited to them. */
export const didAnything = (p: Point, team: TeamKey, id: string): boolean =>
  !!p.steps?.[`${team}:${id}`]?.length || p.events.some((e) => (e.team === team && (e.player === id || !!e.pulled?.includes(id))) || (e.by?.team === team && e.by.player === id));

/**
 * It wasn't them, it was `now`: every trace of `was` in this point becomes that player's (lineup, events, steps, credits,
 * watch marks), and no time is lost. When `now` is on the field too, the two were mixed up, so each gets the other's.
 */
export function changePlayer(p: Point, team: TeamKey, was: string, now: string): Point {
  const ids = team === 'A' ? p.lineupA : p.lineupB;
  if (was === now || !ids.includes(was)) return p;
  const swap = (x: string) => (x === was ? now : x === now ? was : x);
  // Each stays in their own place when two are swapped, so nobody moves in the list or the start box.
  const lineup = ids.includes(now) ? ids : ids.map(swap);
  return {
    ...p,
    ...(team === 'A' ? { lineupA: lineup } : { lineupB: lineup }),
    events: p.events.map((e) => ({
      ...e,
      ...(e.team === team ? { player: swap(e.player), ...(e.pulled && { pulled: e.pulled.map(swap) }) } : {}),
      ...(e.by && e.by.team === team ? { by: { ...e.by, player: swap(e.by.player) } } : {}),
    })),
    ...(p.steps ? { steps: Object.fromEntries(Object.entries(p.steps).map(([k, v]) => [k[0] === team ? `${team}:${swap(k.slice(2))}` : k, v])) } : {}),
    ...(p.watch ? { watch: p.watch.map((w) => (w.team === team && w.player ? { ...w, player: swap(w.player) } : w)) } : {}),
  };
}

/** A blank's id that isn't used yet. */
export const freeBlank = (ids: string[]): string => {
  let i = 1;
  while (ids.includes('?' + i)) i++;
  return '?' + i;
};
