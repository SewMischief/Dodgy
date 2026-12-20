// Keeps saved bunkers in a pose their bunker can take (Goldy, Dec 20: cans never lie down).
import type { Orientation, PlacedBunker } from './types';

/** The bunker as is, or stood up in its first pose when it's saved in one it can't take. */
export function fixPose<B extends Pick<PlacedBunker, 'orientation'>>(b: B, poses: Orientation[] | undefined): B {
  return poses && poses.length && !poses.includes(b.orientation) ? { ...b, orientation: poses[0] } : b;
}
