// The breakout drill's saved times (Goldy, Dec 25): the same ones the older Play kept, under the same name, so none are lost.
import { FIELD_WIDTH, type PlacedBunker } from '../lib/types.ts';

export interface BreakRep {
  id: string;
  at: number;
  /** Seconds from leaving the start box to tucking in. */
  secs: number;
  /** Where the run ended. */
  to: string;
  /** The way you ran: x, y, x, y in field feet, about 5 times a second. */
  route: number[];
}

/** Kept for each field. Past this, the oldest goes, but never your best. */
export const MAX_REPS = 60;
const key = (fieldId: string) => 'dodgy:drills:' + fieldId;

const isRep = (r: BreakRep | null) => !!r && Number.isFinite(r.secs) && Array.isArray(r.route);

export function loadTimes(fieldId: string, store: Pick<Storage, 'getItem'> = localStorage): BreakRep[] {
  try {
    const all: unknown = JSON.parse(store.getItem(key(fieldId)) ?? '[]');
    return Array.isArray(all) ? all.filter(isRep) : [];
  } catch {
    return [];
  }
}

export const bestOf = (reps: BreakRep[]) => reps.reduce<BreakRep | null>((b, r) => (b && b.secs <= r.secs ? b : r), null);

/** Saves the times and returns what was kept. */
export function saveTimes(fieldId: string, reps: BreakRep[], store: Pick<Storage, 'setItem'> = localStorage): BreakRep[] {
  const best = bestOf(reps);
  const last = reps.slice(-MAX_REPS);
  const keep = best && !last.includes(best) ? [best, ...last.slice(1)] : last;
  try {
    store.setItem(key(fieldId), JSON.stringify(keep));
  } catch {
    // Storage is full or off: the times still show until the game closes.
  }
  return keep;
}

/** A name for a bunker: its own name, or its kind and where it sits. */
export function bunkerLabel(b: Pick<PlacedBunker, 'name' | 'x' | 'y'>, kind = 'Bunker'): string {
  if (b.name) return b.name;
  const side = b.y < FIELD_WIDTH / 3 ? 'top' : b.y > (FIELD_WIDTH * 2) / 3 ? 'bottom' : 'middle';
  return `${kind} (${side}, ${Math.round(b.x)} ft)`;
}
