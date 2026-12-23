import type { BunkerType } from './types';

// Some bunkers only reach the size Goldy measured at their fattest spot (Dec 22: "but only in its fattest
// spot"). `belly` is how many feet of the length and width are that swell alone: the edges, corners, and snap
// dots stay on the smaller body, and only the middle of the big sides bows out to the full size. The swell
// itself is part of the 3D shape files (scripts/belly.mjs puts it there).

/** The bunker at its corners, without the swell in the middle. */
export const bodySize = <T extends Pick<BunkerType, 'length' | 'width' | 'belly'>>(t: T): T =>
  t.belly ? { ...t, length: t.length - (t.belly.length ?? 0), width: t.width - (t.belly.width ?? 0) } : t;
