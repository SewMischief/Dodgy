// Which Dodgy made a copy (Plan B step 1). Every saved copy that leaves the device carries `made`, so copies
// from different versions are never combined by guesswork.
//
// APP_VERSION is when its code was committed (year.month.day.hour-minute, UTC), so a later one always sorts higher.
// DATA_VERSION goes up only when the shape of saved data changes. A file with a higher one than this device knows is
// refused with a plain message; anything else reads as before. A file is stamped with the lowest one that reads it, so
// an older Dodgy still opens everything it can.
// 2: breakouts with drawn steps (v3.87). An older Dodgy would show them wrong, and mix them up when changing one.
// 3: scouted points where each player has steps of their own (v3.89). An older Dodgy would read them as team moments,
//    and claim an order between players that nobody saw.

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const DATA_VERSION = 3;

/**
 * The release number shown small in the lower left of every page (Goldy, Dec 20: until the official launch, so a
 * glance says whether this is the newest or the page needs a refresh). Goes up with every change that goes live.
 */
export const RELEASE = 'v4.67';

export interface Made {
  app: string;
  data: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Whether any of these breakouts has drawn routes, several shots, or steps nobody waits for. */
export const drawnSteps = (breakouts: unknown): boolean =>
  Array.isArray(breakouts) &&
  breakouts.some((b) => isObj(b) && (b.own !== undefined || (Array.isArray(b.slots) && b.slots.some((s) => isObj(s) && Array.isArray(s.steps) && s.steps.some((t) => isObj(t) && (t.path || t.shots))))));

/** Whether any of these games has a point where each player has steps of their own. */
export const ownSteps = (matches: unknown): boolean => Array.isArray(matches) && matches.some((m) => isObj(m) && Array.isArray(m.points) && m.points.some((p) => isObj(p) && !!p.steps));

/** The stamp put on every copy this device makes, given the breakouts and games in it. */
export const made = (breakouts?: unknown, matches?: unknown): Made => ({ app: APP_VERSION, data: ownSteps(matches) ? 3 : drawnSteps(breakouts) ? 2 : 1 });

/** Stops a copy this device can't read safely. Copies from before stamps existed read as data version 1. */
export function checkMade(file: unknown, mine = DATA_VERSION): void {
  const m = (file as { made?: Partial<Made> } | null)?.made;
  const data = typeof m?.data === 'number' ? m.data : 1;
  if (data > mine) {
    const app = typeof m?.app === 'string' ? ` (${m.app.slice(0, 20)})` : '';
    // Dodgy and Field Day both say this, so it names neither.
    throw new Error(`This file comes from a newer version${app}. Update this device first: open the app with signal, then App settings › Profile › Update now.`);
  }
}
