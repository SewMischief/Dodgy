// Play movement feel: momentum, slides, dives, and the aim curve. Pure math, no Three.js, so it can be tested on its own.
// Units are feet and seconds. Velocity is world (x, z), the same as the 3D scene.

export type Pose = 'stand' | 'crouch' | 'prone';
/** What the body is doing right now. A slide ignores the stick, and a dive ignores most of it. */
export type Act = 'move' | 'slide' | 'dive';

export interface MoveState {
  vx: number;
  vz: number;
  act: Act;
  /** Seconds into the current slide or dive. */
  t: number;
  /** Seconds until you can slide again. */
  wait: number;
}

/**
 * A player's top speed, and how it builds: quick off the mark, then easing toward the top. It gives 10 yards in about
 * 2 seconds, 20 in 3, and 40 in 5, like Goldy's sprint splits, and matches the speedball game.
 */
export const TOP_SPEED = 30;
const PUSH_OFF = 45;
const PUSH_OFF_TO = 8;
const BUILD_SECS = 1.15;
/** Turning back against your own speed: plant and cut, at least as hard as letting go. */
const PLANT = 90;
/** How fast sideways drift, and speed you no longer want, fade (per second). */
const GRIP = 9;
/** The slowest you can be going and still slide from a crouch tap, or dive. */
export const SLIDE_MIN = 11;
export const DIVE_MIN = 8;
/**
 * A slide starts a little faster than you were going, within these, and fades to a small part of that. About 5 ft from a
 * walk and 10 at a sprint. The same numbers as the speedball game's slide.
 */
const SLIDE_PUSH = 6;
export const SLIDE_SLOWEST = 14;
export const SLIDE_FASTEST = 28;
export const SLIDE_SECS = 0.7;
const SLIDE_LEFT = 0.15;
/** Your speed bends a slide toward the way you were running, by up to this at a full sprint (so sideways goes 65°). */
const SLIDE_BEND = (25 * Math.PI) / 180;
/** Seconds on your feet before the next slide. */
export const SLIDE_WAIT = 0.4;
/** A dive: a push forward, a short time in the air, then a belly slide. */
export const DIVE_BOOST = 5;
export const DIVE_MAX = 30;
export const DIVE_AIR = 0.32;
export const DIVE_FRICTION = 26;
/** How much the stick can steer a dive (radians per second at a full side push). */
const DIVE_STEER = 0.9;

export const newMove = (): MoveState => ({ vx: 0, vz: 0, act: 'move', t: 0, wait: 0 });
export const speedOf = (m: { vx: number; vz: number }) => Math.hypot(m.vx, m.vz);

/** Speeds up, turns, or slows a runner toward (wantX, wantZ), over dt seconds. */
export function runStep(m: { vx: number; vz: number }, wantX: number, wantZ: number, dt: number): void {
  const fade = Math.exp(-dt * GRIP);
  const want = Math.hypot(wantX, wantZ);
  if (want < 0.5) {
    m.vx *= fade;
    m.vz *= fade;
    if (speedOf(m) < 0.05) m.vx = m.vz = 0;
    return;
  }
  const ux = wantX / want;
  const uz = wantZ / want;
  let along = m.vx * ux + m.vz * uz;
  const sx = (m.vx - along * ux) * fade;
  const sz = (m.vz - along * uz) * fade;
  if (along > want) along = want + (along - want) * fade;
  else {
    const rate = along < 0 ? Math.max(PLANT, -along * GRIP) : along < PUSH_OFF_TO ? PUSH_OFF : Math.max(3, TOP_SPEED - along) / BUILD_SECS;
    along = Math.min(want, along + rate * dt);
  }
  m.vx = along * ux + sx;
  m.vz = along * uz + sz;
}

/** The part of a slide's first speed left after t seconds. */
const slideLeft = (t: number) => Math.max(SLIDE_LEFT, 1 - t / SLIDE_SECS);

/**
 * One step of running. `wantX/wantZ` is where the stick asks to go (already scaled to the pose's speed).
 * `side` is the stick's sideways push (-1..1), used only to steer a dive.
 * Returns the pose the body should end up in when a slide or dive finishes, or null.
 */
export function stepMove(m: MoveState, wantX: number, wantZ: number, side: number, dt: number): Pose | null {
  if (dt <= 0) return null;
  if (m.act === 'move') {
    m.wait = Math.max(0, m.wait - dt);
    runStep(m, wantX, wantZ, dt);
    return null;
  }
  const t0 = m.t;
  m.t += dt;
  if (m.act === 'slide') {
    // By how much the speed drops, so a bunker in the way still takes its share.
    const k = slideLeft(m.t) / slideLeft(t0);
    m.vx *= k;
    m.vz *= k;
    if (m.t < SLIDE_SECS) return null;
    m.act = 'move';
    m.wait = SLIDE_WAIT;
    return 'crouch';
  }
  // Steer a little, then let the ground slow it down.
  if (side) {
    const a = side * DIVE_STEER * dt;
    const c = Math.cos(a);
    const s = Math.sin(a);
    [m.vx, m.vz] = [m.vx * c - m.vz * s, m.vx * s + m.vz * c];
  }
  const sp = speedOf(m);
  const inAir = m.t < DIVE_AIR;
  const next = Math.max(0, sp - (inAir ? 0 : DIVE_FRICTION) * dt);
  if (sp > 0) {
    m.vx *= next / sp;
    m.vz *= next / sp;
  }
  if (!inAir && next < 1) {
    m.act = 'move';
    m.vx = m.vz = 0;
    return 'prone';
  }
  return null;
}

/** Starts a slide toward (dx, dz) from however you're moving. Returns false right after another slide. */
export function slideTo(m: MoveState, dx: number, dz: number): boolean {
  if (m.wait > 0) return false;
  const speed = speedOf(m);
  const way = speed ? Math.atan2(m.vz, m.vx) : 0;
  const off = Math.atan2(dz, dx) - way;
  const a = way + off - SLIDE_BEND * Math.min(1, speed / TOP_SPEED) * Math.sin(off);
  const v = Math.max(SLIDE_SLOWEST, Math.min(SLIDE_FASTEST, speed + SLIDE_PUSH));
  m.vx = Math.cos(a) * v;
  m.vz = Math.sin(a) * v;
  m.act = 'slide';
  m.t = 0;
  return true;
}

/** Starts a slide the way you were running. Returns false (and changes nothing) when you're not going fast enough. */
export function startSlide(m: MoveState, vx: number, vz: number): boolean {
  const sp = Math.hypot(vx, vz);
  if (sp < SLIDE_MIN || m.wait > 0) return false;
  m.vx = vx;
  m.vz = vz;
  return slideTo(m, vx, vz);
}

/** Starts a dive from a run. Returns false when you're not going fast enough. */
export function startDive(m: MoveState, vx: number, vz: number): boolean {
  const sp = Math.hypot(vx, vz);
  if (sp < DIVE_MIN) return false;
  const k = Math.min(DIVE_MAX, sp + DIVE_BOOST) / sp;
  m.vx = vx * k;
  m.vz = vz * k;
  m.act = 'dive';
  m.t = 0;
  return true;
}

/** Height of the body off the ground during a dive's flight (a small hop), in feet. */
export function diveLift(t: number): number {
  if (t <= 0 || t >= DIVE_AIR) return 0;
  const u = t / DIVE_AIR;
  return 4 * 0.9 * u * (1 - u);
}

/**
 * Turning with a finger: slow drags turn finely, quick swipes turn further (like a phone shooter's aim curve).
 * Takes how far the finger moved (px) and how fast (px per second); returns radians.
 */
export function aimTurn(px: number, pxPerSec: number): number {
  const fast = Math.min(1, Math.max(0, (Math.abs(pxPerSec) - 250) / 1500));
  return px * 0.0036 * (1 + fast * 1.4);
}
