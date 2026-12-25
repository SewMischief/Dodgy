// One World Cup 2026 in Dodgy and Field Day (Goldy, Dec 24): Goldy's own build. Matches, replays, and plans point at
// Dodgy's bunkers by id, so its bunkers move onto the build and keep their ids, names, and twins. Pure, so it can be tested.
import type { PlacedBunker } from '../lib/types';

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
const samePose = (a: PlacedBunker, b: PlacedBunker) => near(a.x, b.x) && near(a.y, b.y) && a.rot === b.rot && a.orientation === b.orientation;

/** Each start bunker's own bunker in the build: the closest of its type, the closest pairs first. */
function pairUp(start: PlacedBunker[], build: PlacedBunker[]): Map<string, PlacedBunker> {
  const pairs = start.flatMap((s) => build.filter((b) => b.typeId === s.typeId).map((b) => ({ s, b, d: Math.hypot(s.x - b.x, s.y - b.y) }))).sort((p, q) => p.d - q.d);
  const out = new Map<string, PlacedBunker>();
  const taken = new Set<PlacedBunker>();
  for (const { s, b } of pairs) {
    if (out.has(s.id) || taken.has(b)) continue;
    out.set(s.id, b);
    taken.add(b);
  }
  return out;
}

/**
 * Moves every bunker that still sits just as the layout started (`start`) to its spot in `build`. One someone moved,
 * turned, or added is left alone. Returns the same array when nothing changed.
 */
export function matchBuild(mine: PlacedBunker[], start: PlacedBunker[], build: PlacedBunker[]): PlacedBunker[] {
  const spots = pairUp(start, build);
  const was = new Map(start.map((b) => [b.id, b]));
  let changed = false;
  const out = mine.map((b) => {
    const from = was.get(b.id);
    const to = spots.get(b.id);
    if (!from || !to || !samePose(b, from)) return b;
    changed = true;
    return { ...b, x: to.x, y: to.y, rot: to.rot, orientation: to.orientation, flip: to.flip, set: b.set || to.set };
  });
  return changed ? out : mine;
}
