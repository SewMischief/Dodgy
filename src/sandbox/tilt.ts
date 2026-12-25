// Moving the iPhone in Play: turning it turns your aim, and tipping it sideways, like a steering wheel, leans you out.
// The idea and the numbers come from Oops's speedball game. The math is pure, so it can be tested on its own.

const DEG = Math.PI / 180;
/** Your aim turns this much further than the phone does. */
export const AIM_GAIN = 1.5;
/** Slower than this is your hands shaking, degrees a second. */
const SHAKE = 0.9;
/** Tip this far to lean, and back to this to stand straight, so it doesn't flicker in between. Degrees. */
const LEAN_IN = 10;
const LEAN_OUT = 6;
/** However you hold the phone when you start counts as level, up to this many degrees. */
const MOST_LEVEL = 15;
/** Level follows a change in how you hold the phone, over about this many seconds. */
const SETTLE = 4;

export interface Turn {
  /** Radians: left is positive, and up is positive. */
  yaw: number;
  pitch: number;
  lean: -1 | 0 | 1;
}

const wrap = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** Follows a phone's readings (degrees, with `angle` the screen's rotation and `t` in milliseconds) and says how it moved since the last one. */
export function makeTilt(): (alpha: number, beta: number, gamma: number, angle: number, t: number) => Turn {
  let last: { q: number[]; roll: number; angle: number; t: number } | null = null;
  let level = 0;
  let lean: -1 | 0 | 1 = 0;
  return (alpha, beta, gamma, angle, t) => {
    const [a, b, g] = [alpha, beta, gamma].map((v) => (v * DEG) / 2);
    const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
    const q = [ca * cb * cg - sa * sb * sg, ca * sb * cg - sa * cb * sg, ca * cb * sg + sa * sb * cg, ca * sb * sg + sa * cb * cg];
    const [cA, sA] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
    // How far the screen's right edge is down, in degrees.
    const roll = Math.asin(wrap(Math.cos(2 * b) * Math.sin(2 * g) * cA + Math.sin(2 * b) * sA, 1)) / DEG;
    const was = last;
    last = { q, roll, angle, t };
    if (!was || was.angle !== angle) {
      level = wrap(roll, MOST_LEVEL);
      lean = 0;
      return { yaw: 0, pitch: 0, lean };
    }
    const dt = Math.max(0.004, (t - was.t) / 1000);
    const off = roll - level;
    lean = Math.abs(off) > (lean === Math.sign(off) ? LEAN_OUT : LEAN_IN) ? (off > 0 ? 1 : -1) : 0;
    if (!lean) level = wrap(level + off * Math.min(1, dt / SETTLE), MOST_LEVEL);
    // The small turn since the last reading, about the phone's own axes.
    const o = was.q;
    const s = o[0] * q[0] + o[1] * q[1] + o[2] * q[2] + o[3] * q[3] < 0 ? -2 : 2;
    const rx = s * (o[0] * q[1] - o[1] * q[0] - o[2] * q[3] + o[3] * q[2]);
    const ry = s * (o[0] * q[2] + o[1] * q[3] - o[2] * q[0] - o[3] * q[1]);
    const n = Math.hypot(rx, ry);
    // A jump is the phone waking up, not you.
    if (n > 0.4 || n / dt < SHAKE * DEG) return { yaw: 0, pitch: 0, lean };
    // Tipping it to lean barely moves your aim.
    const k = AIM_GAIN * (Math.abs(roll - was.roll) * DEG > 1.2 * n ? 0.2 : 1);
    return { yaw: (rx * sA + ry * cA) * k, pitch: (rx * cA - ry * sA) * k, lean };
  };
}

type Asks = { requestPermission?: () => Promise<string> };

/**
 * Starts listening, and returns a way to stop. iPhones ask first, and only after a tap, so call it from one:
 * 'tap' means it has to be asked again from a tap, and 'no' that the answer was no (or there's nothing to feel motion with).
 */
export async function startTilt(onTurn: (t: Turn) => void): Promise<(() => void) | 'tap' | 'no'> {
  const D = window.DeviceOrientationEvent as unknown as Asks | undefined;
  if (!D) return 'no';
  try {
    if (D.requestPermission && (await D.requestPermission()) !== 'granted') return 'no';
  } catch {
    return 'tap';
  }
  const read = makeTilt();
  const hear = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    onTurn(read(e.alpha ?? 0, e.beta, e.gamma, screen.orientation?.angle ?? (window.orientation as number | undefined) ?? 0, e.timeStamp));
  };
  window.addEventListener('deviceorientation', hear);
  return () => window.removeEventListener('deviceorientation', hear);
}
