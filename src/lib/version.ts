// Which Dodgy made a copy (Plan B step 1). Every saved copy that leaves the device carries `made`, so copies
// from different versions are never combined by guesswork.
//
// APP_VERSION is the build time (year.month.day.hour-minute, UTC), so a later build always sorts higher.
// DATA_VERSION goes up only when the shape of saved data changes (steps 4 and 5 will raise it). A file with a
// higher DATA_VERSION than this device knows is refused with a plain message; anything else reads as before.

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const DATA_VERSION = 1;

/**
 * The release number shown small in the lower left of every page (Goldy, Dec 20: until the official launch, so a
 * glance says whether this is the newest or the page needs a refresh). Goes up with every change that goes live.
 */
export const RELEASE = 'v3.46';

export interface Made {
  app: string;
  data: number;
}

/** The stamp put on every copy this device makes. */
export const made = (): Made => ({ app: APP_VERSION, data: DATA_VERSION });

/** Stops a copy this device can't read safely. Copies from before stamps existed read as data version 1. */
export function checkMade(file: unknown, mine = DATA_VERSION): void {
  const m = (file as { made?: Partial<Made> } | null)?.made;
  const data = typeof m?.data === 'number' ? m.data : 1;
  if (data > mine) {
    const app = typeof m?.app === 'string' ? ` (version ${m.app.slice(0, 20)})` : '';
    throw new Error(`This file comes from a newer Dodgy${app}. Update this device first: open Dodgy with signal, then Your profile › Update now.`);
  }
}
