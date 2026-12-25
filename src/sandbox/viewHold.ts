// Looking through the player's eyes: where the marker sits on screen, and how it moves as you run and shoot.
// Pure math with no Three.js, so it can be tested on its own. Feet, from the eyes: right, up, and forward.

export interface Hold {
  x: number;
  y: number;
  z: number;
  /** Tip up, radians. */
  tip: number;
  /** Your left hand is up pouring a pod, 0 to 1. */
  load: number;
}

/** Feet per step at a run. */
const STRIDE = 5;
/** How fast a shot's kick fades, per second. */
const KICK_FADE = 9;
/** The view's half height a foot out (the camera is 70° tall). */
const HALF = Math.tan((35 * Math.PI) / 180);
const OUT = 1.2;

export const fadeKick = (kick: number, dt: number) => Math.max(0, kick - dt * KICK_FADE);

/**
 * Where the marker goes. `aspect` is the screen's width over its height: on an upright phone it comes in toward the
 * middle, so it isn't cut off or under Shoot. `ran` is feet run so far, and `effort` 0 (still) to 1 (sprinting).
 * `load` is how far it's tipped to pour in a pod, 0 to 1.
 */
export function holdAt(aspect: number, ran: number, effort: number, kick: number, load = 0): Hold {
  const step = (ran / STRIDE) * Math.PI;
  return {
    x: Math.min(0.5, HALF * OUT * aspect * 0.5) + Math.sin(step) * 0.05 * effort,
    y: (aspect < 1 ? -0.38 : -0.46) - Math.abs(Math.cos(step)) * 0.04 * effort - load * 0.1,
    z: OUT - kick * 0.09,
    tip: kick * 0.03 + load * 0.2,
    load,
  };
}

/** How much your eyes rise and fall as you run, feet: once a step. */
export const eyeBob = (ran: number, effort: number) => Math.sin((ran / STRIDE) * Math.PI * 2) * 0.1 * effort;
