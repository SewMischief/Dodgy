// A flick of the Play stick while you're moving: a quick snap of the thumb, any way. Steering, even hard, is slower.
// Pure math, no Three.js, so it can be tested on its own. Screen directions: x right, y down.

/** How far (as a part of the stick's radius) and how fast (radii per millisecond) the thumb has to snap. */
export const FLICK_FAR = 0.6;
export const FLICK_FAST = 0.0118;
/** A snap straight across the middle has to be faster, so dodging side to side never slides you. */
export const FLICK_ACROSS = 0.02;
/** Straight across means the thumb was this far out on the other side, this many ms ago or less. */
const HELD = 0.5;
const HELD_MS = 170;
/** Only this much of the thumb's path counts, in ms. */
const WINDOW = 95;
/** You have to be moving already, in feet per second, so pushing off from a stop is never a flick. */
export const FLICK_MOVING = 4;
/** At a real run, a flick straight down is a dive. */
export const FLICK_DIVE = 15;

interface Point {
  x: number;
  y: number;
  t: number;
  speed: number;
}

/** Follows one touch on the stick. */
export function makeFlick() {
  let path: Point[] = [];
  return {
    clear() {
      path = [];
    },
    /** The thumb is at (x, y), in stick radii from the middle, at `t` ms, and you're going `speed`. Returns the flick's direction (length 1), or null. */
    add(x: number, y: number, t: number, speed: number): { x: number; y: number } | null {
      const last = path[path.length - 1];
      // A resting thumb sends nothing, so it was still there until just now.
      if (last && t - last.t > 40) path.push({ ...last, t: t - 16, speed });
      path.push({ x, y, t, speed });
      while (path.length > 2 && t - path[0].t > HELD_MS) path.shift();
      for (const p of path) {
        const far = Math.hypot(x - p.x, y - p.y);
        if (t - p.t > WINDOW || p.speed < FLICK_MOVING || far <= FLICK_FAR) continue;
        const d = { x: (x - p.x) / far, y: (y - p.y) / far };
        const across = path.some((q) => q.x * d.x + q.y * d.y < -HELD);
        if (far / Math.max(8, t - p.t) > (across ? FLICK_ACROSS : FLICK_FAST)) {
          path = [];
          return d;
        }
      }
      return null;
    },
  };
}

/** Slide the way you flicked, except straight down at a run, which dives. */
export const flickAct = (d: { x: number; y: number }, speed: number): 'slide' | 'dive' => (d.y > Math.abs(d.x) * 1.4 && speed >= FLICK_DIVE ? 'dive' : 'slide');

/** A stick direction as a world direction (scene x, z) when facing `yaw`. */
export function stickWorld(d: { x: number; y: number }, yaw: number): { x: number; z: number } {
  return { x: Math.sin(yaw) * d.y + Math.cos(yaw) * d.x, z: Math.cos(yaw) * d.y - Math.sin(yaw) * d.x };
}
