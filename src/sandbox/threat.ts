// Where shots at you come from, in Play: the arrows around the crosshair and which ear a passing ball is heard in.
// Pure math, no Three.js, so it can be tested on its own. Scene feet and radians.

/** How long an arrow stays after a shot, in seconds. It fades the whole time. */
export const ARROW_SECS = 1;
/** An opponent's ball this close to your head is heard going by (feet). */
export const NEAR_MISS = 6;

/** Which way something is from where you face: 0 is straight ahead, positive is to your right, ±π is behind you. */
export function bearing(yaw: number, dx: number, dz: number): number {
  const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
  const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  return Math.atan2(right, ahead);
}

/** How strong the arrow for a shot is, 0 (none) to 1. None while the shooter is on screen: you can see them. */
export function arrowStrength(angle: number, halfView: number, age: number): number {
  if (age < 0 || age >= ARROW_SECS || Math.abs(angle) < halfView) return 0;
  return 1 - age / ARROW_SECS;
}

/** Left (-1) to right (1) for a sound at this bearing. Kept off the very ends, so it is never in one ear only. */
export const panOf = (angle: number): number => Math.sin(angle) * 0.85;
