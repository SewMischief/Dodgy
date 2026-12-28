import type { Played, Step } from './breakoutPlay';
import { type Move, type Pt, gap, startFrom } from './runs.ts';
import { FIELD_WIDTH } from '../lib/types.ts';

// Players in the start box cover each other on a small screen, so they're drawn further apart. That's only how it
// looks: what's saved, and every stat and replay, keeps the real start spots.

/** How far apart (feet) they're drawn, instead of 7. */
const APART = 12.6;

/** Where a start spot this far down the field is drawn. */
export const apart = (y: number) => FIELD_WIDTH / 2 + ((y - FIELD_WIDTH / 2) * APART) / 7;

const pairs = (f: number[]): Pt[] => Array.from({ length: f.length >> 1 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);

/** The same point, drawn with everyone's start spot further from the next. A run still ends where it did. */
export function spreadOut(b: Played): Played {
  const starts = b.starts!.map(([x, y]): Pt => [x, apart(y)]);
  return {
    ...b,
    starts,
    slots: b.slots.map((slot, i) => {
      const [real, drawn] = [b.starts![i], starts[i]];
      let home = true;
      const steps = slot.steps.map((s): Step => {
        if (!home) return s;
        if (s.path) {
          home = false;
          return { ...s, path: startFrom(pairs(s.path), drawn).flat() };
        }
        // Still in the start box: they only shot from there.
        if (gap([s.x, s.y], real) < 0.06) return { ...s, x: drawn[0], y: drawn[1] };
        home = false;
        return s;
      });
      return { ...slot, steps };
    }),
  };
}

/**
 * A run as drawn, put back where that step really starts: the one that spreadOut() shows as this. How far each spot moves
 * depends on the length of the line it's on, so it's worked out in a few rounds, and drawing it again never shifts it.
 */
export function toReal(m: Move, start: Pt): Move {
  if (!m.path.length || gap(m.path[0], start) < 0.02) return m;
  let path = startFrom(m.path, start);
  for (let k = 0; k < 12; k++) {
    const shown = startFrom(path, m.path[0]);
    path = path.map(([x, y], i) => [x + m.path[i][0] - shown[i][0], y + m.path[i][1] - shown[i][1]]);
  }
  return { ...m, path };
}
