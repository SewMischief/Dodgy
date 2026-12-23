/**
 * How near the 3D camera starts drawing, in feet. A screen sorts what is in front by depth, and it only has so many
 * depth steps, nearly all of them spent right in front of the camera. Drawing from 0.1 ft while 150 ft up left about
 * one step between flat layers on the ground, so the grass broke up into blocks when zooming (Goldy, Dec 22).
 * Up high nothing is close to the camera, so drawing starts farther out and the ground gets the steps back.
 */
const CLOSE = 0.1;
/** Above this eye height nobody is standing at a bunker, so the last foot in front of the camera isn't needed. */
const LOFTY = 20;
/** Trees and thrown bunkers stay under this height. */
const TALLEST = 50;

export function nearFor(eye: number): number {
  if (eye < LOFTY) return CLOSE;
  // 0.4: a point in the corner of a wide screen is about half as deep as it is far.
  return Math.max(1, (eye - TALLEST) * 0.4);
}
