// Play movement feel: momentum, slides, dives, and the aim curve. Pure math, no Three.js, so it can be tested on its own.
// Units are feet and seconds. Velocity is world (x, z), the same as the 3D scene.

export type Pose = 'stand' | 'crouch' | 'prone';
/** What the body is doing right now. Slide and dive carry speed and ignore most of the stick. */
export type Act = 'move' | 'slide' | 'dive';

export interface MoveState {
  vx: number;
  vz: number;
  act: Act;
  /** Seconds into the current slide or dive. */
  t: number;
}

/** Speeding up: about a quarter second to full run. */
export const ACCEL = 60;
/** Letting go of the stick. */
export const DECEL = 70;
/** Turning hard (more than about 100°): plant and cut. */
export const CUT = 95;
/** Fastest you can be going and still start a slide or a dive. */
export const SLIDE_MIN = 11;
export const DIVE_MIN = 8;
/** A slide's speed at the start (at least) and how fast the ground slows it. */
export const SLIDE_SPEED = 17;
export const SLIDE_FRICTION = 15;
export const SLIDE_END = 5;
export const SLIDE_MAX_T = 1.1;
/** A dive: a push forward, a short time in the air, then a belly slide. */
export const DIVE_BOOST = 5;
export const DIVE_MAX = 26;
export const DIVE_AIR = 0.32;
export const DIVE_FRICTION = 26;
/** How much the stick can steer a slide or dive (radians per second at a full side push). */
export const SLIDE_STEER = 0.9;

export const newMove = (): MoveState => ({ vx: 0, vz: 0, act: 'move', t: 0 });
export const speedOf = (m: { vx: number; vz: number }) => Math.hypot(m.vx, m.vz);

/**
 * One step of running. `wantX/wantZ` is where the stick asks to go (already scaled to the pose's speed).
 * `side` is the stick's sideways push (-1..1), used only to steer a slide or dive.
 * Returns the pose the body should end up in when a slide or dive finishes, or null.
 */
export function stepMove(m: MoveState, wantX: number, wantZ: number, side: number, dt: number): Pose | null {
  if (dt <= 0) return null;
  if (m.act === 'move') {
    const dvx = wantX - m.vx;
    const dvz = wantZ - m.vz;
    const dv = Math.hypot(dvx, dvz);
    const want = Math.hypot(wantX, wantZ);
    const have = speedOf(m);
    let rate = want > have ? ACCEL : DECEL;
    // A hard change of direction bleeds speed faster, like planting a foot.
    if (want > 0.5 && have > 2 && (wantX * m.vx + wantZ * m.vz) / (want * have) < -0.17) rate = CUT;
    rate *= dt;
    if (dv <= rate) {
      m.vx = wantX;
      m.vz = wantZ;
    } else {
      m.vx += (dvx / dv) * rate;
      m.vz += (dvz / dv) * rate;
    }
    return null;
  }
  m.t += dt;
  // Steer a little, then let the ground slow it down.
  if (side) {
    const a = side * SLIDE_STEER * dt;
    const c = Math.cos(a);
    const s = Math.sin(a);
    [m.vx, m.vz] = [m.vx * c - m.vz * s, m.vx * s + m.vz * c];
  }
  const sp = speedOf(m);
  const inAir = m.act === 'dive' && m.t < DIVE_AIR;
  const fric = inAir ? 0 : m.act === 'dive' ? DIVE_FRICTION : SLIDE_FRICTION;
  const next = Math.max(0, sp - fric * dt);
  if (sp > 0) {
    m.vx *= next / sp;
    m.vz *= next / sp;
  }
  if (m.act === 'slide' && (next < SLIDE_END || m.t > SLIDE_MAX_T)) {
    m.act = 'move';
    return 'crouch';
  }
  if (m.act === 'dive' && !inAir && next < 1) {
    m.act = 'move';
    m.vx = m.vz = 0;
    return 'prone';
  }
  return null;
}

/** Starts a slide from a run. Returns false (and changes nothing) when you're not going fast enough. */
export function startSlide(m: MoveState, vx: number, vz: number): boolean {
  const sp = Math.hypot(vx, vz);
  if (sp < SLIDE_MIN) return false;
  const k = Math.max(sp, SLIDE_SPEED) / sp;
  m.vx = vx * k;
  m.vz = vz * k;
  m.act = 'slide';
  m.t = 0;
  return true;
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
