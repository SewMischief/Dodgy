/** Height stick math (3D Walk): stepping between stops, and rising or sinking while the knob is held. */

/** The next stop up (dir 1) or down (dir -1) from a height; stays at the end when there is none. */
export function nextStop(stops: number[], from: number, dir: 1 | -1): number {
  if (dir > 0) return stops.find((v) => v > from + 0.15) ?? stops[stops.length - 1];
  return [...stops].reverse().find((v) => v < from - 0.15) ?? stops[0];
}

/**
 * The height after dt seconds with the knob pushed (-1 full down to 1 full up).
 * Speed grows with height (a full push doubles or halves it in about 0.7 s), so it is fine near the ground and quick up high.
 */
export function climb(from: number, push: number, dt: number, min: number, max: number): number {
  if (Math.abs(push) < 0.05) return from;
  const rate = Math.sign(push) * Math.pow(Math.min(1, Math.abs(push)), 1.6) * 1.4;
  const v = Math.max(from, 1) * Math.pow(2, rate * dt) - Math.max(from, 1) + from;
  return Math.max(min, Math.min(max, v));
}

/** Keyboard height (Goldy, Dec 20): hold E to rise, C to sink, like W A S D move you. Both or neither = stay. */
export function keyClimb(keys: Set<string>): -1 | 0 | 1 {
  return ((keys.has('e') ? 1 : 0) - (keys.has('c') ? 1 : 0)) as -1 | 0 | 1;
}

/** Rising or sinking above this height (ft) tilts the view to keep the same spot on the ground in sight. */
export const TILT_ABOVE = 10;

/** How far ahead (ft) the view meets the ground; looking level or up counts as mid-field. */
export function groundDistance(eye: number, pitch: number): number {
  const d = pitch < -0.03 ? eye / Math.tan(-pitch) : 80;
  return Math.max(15, Math.min(160, d));
}

/** The downward tilt that looks at a spot this far ahead from this height. */
export function pitchFor(eye: number, dist: number): number {
  return Math.max(-1.45, -Math.atan(eye / dist));
}
