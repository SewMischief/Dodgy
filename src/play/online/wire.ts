// What one phone tells the other, 30 times a second: where you are and how you're standing, and any paint you shot or hits you took since the last one.
// Packed small, and rounded to less than you could see. Pure, so it can be tested without the game.

/** Someone's place and pose at one moment: the same numbers the game keeps to draw its replays (snap in game.js). */
export interface Move {
  x: number; y: number;
  /** Which way they face, and how far up or down the marker points, in radians. */
  a: number; pi: number;
  lx: number; ly: number; vx: number; vy: number;
  lift: number; sunk: number;
  /** How far they've run, in feet. It wraps around at LAP. */
  step: number;
  tk: number; tw: number; cr: number; sw: number;
  dive: number; slide: number; glide: number; sT: number; rise: number; l0: number; air: number; arc: number; rl: number;
  st: number; out: boolean; left: boolean; gun: boolean; full: boolean; hk: number;
}
/** One ball, after its scatter: when, where from, and how fast. Both phones fly it from here, and get the same flight. */
export interface Shot { id: number; k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; /** Which of the four paints. */ paint: number }
/** What became of a ball that reached someone: they're out, or it bounced. own: the ball is the caller's own, so the shooter decided. */
export interface Call { id: number; k: number; out: boolean; own: boolean; x: number; y: number; z: number }
/** One update. k is the game's tick, 60 a second, on the room's clock. gen is which visit to the room this is, so updates from before a reload don't count.
    clear says the direct road brings nearly everything here, so the relay can rest (roads.ts). */
export interface Update { gen: number; seq: number; k: number; point: number; clear: boolean; move: Move; shots: Shot[]; calls: Call[] }

const TAU = Math.PI * 2;
type Kind = 'u8' | 'i8' | 'u16' | 'i16';
const SIZE: Record<Kind, number> = { u8: 1, i8: 1, u16: 2, i16: 2 };
/** Each number in a move: how finely it's rounded, and what it goes in. */
const MOVE: Array<[keyof Move, number, Kind]> = [
  ['x', 0.01, 'i16'], ['y', 0.01, 'i16'], ['a', TAU / 65536, 'u16'], ['pi', 0.01, 'i8'], ['lx', 0.03, 'i8'], ['ly', 0.03, 'i8'], ['vx', 0.3, 'i8'], ['vy', 0.3, 'i8'],
  ['lift', 0.005, 'u8'], ['sunk', 0.01, 'u8'], ['step', 0.05, 'u16'], ['tk', 0.005, 'u8'], ['tw', 0.01, 'i8'], ['cr', 0.005, 'u8'], ['sw', 0.005, 'u8'],
  ['dive', 0.005, 'u8'], ['slide', 0.01, 'u8'], ['glide', 0.2, 'u8'], ['sT', 0.01, 'u8'], ['rise', 0.005, 'u8'], ['l0', 0.005, 'u8'], ['air', 0.005, 'u8'], ['arc', 0.02, 'u8'], ['rl', 0.01, 'u8'],
];
/** Only a full turn and the distance run may wrap around. Anything else stops at its edge. */
const WRAPS = new Set<keyof Move>(['a', 'step']);
/** Where the distance run starts over, in feet. */
export const LAP = 65536 * 0.05;
const PLACE = 0.01, SPEED = 0.02;
const UPDATE = 1, SHOT = 1, CALL = 2;
const HEAD = 10, MOVED = MOVE.reduce((n, [, , k]) => n + SIZE[k], 1), SHOTS = 17, CALLS = 11;

const edge = (n: number, kind: Kind) => {
  const bits = SIZE[kind] * 8, top = kind[0] === 'i' ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
  return Math.min(top, Math.max(kind[0] === 'i' ? -top : 0, n));
};
const write = (d: DataView, at: number, kind: Kind, n: number) => (kind === 'u8' ? d.setUint8(at, n) : kind === 'i8' ? d.setInt8(at, n) : kind === 'u16' ? d.setUint16(at, n) : d.setInt16(at, n));
const read = (d: DataView, at: number, kind: Kind) => (kind === 'u8' ? d.getUint8(at) : kind === 'i8' ? d.getInt8(at) : kind === 'u16' ? d.getUint16(at) : d.getInt16(at));
/** A number as it will arrive. */
const rounded = (v: number, by: number) => edge(Math.round(v / by), 'i16') * by;

/** A shot as the other phone will read it. Fly this one yourself too, so both fly the same ball. */
export const asSent = (s: Shot): Shot => ({ ...s, x: rounded(s.x, PLACE), y: rounded(s.y, PLACE), z: rounded(s.z, PLACE), vx: rounded(s.vx, SPEED), vy: rounded(s.vy, SPEED), vz: rounded(s.vz, SPEED) });

export function pack(u: Update): Uint8Array {
  const out = new Uint8Array(HEAD + MOVED + u.shots.length * SHOTS + u.calls.length * CALLS), d = new DataView(out.buffer), m = u.move;
  d.setUint8(0, UPDATE);
  d.setUint8(1, u.gen);
  d.setUint16(2, u.seq);
  d.setUint32(4, u.k);
  d.setUint8(8, u.point);
  d.setUint8(9, (u.shots.length + u.calls.length) | (+u.clear << 7));
  let at = HEAD;
  for (const [f, by, kind] of MOVE) {
    const n = Math.round((m[f] as number) / by);
    write(d, at, kind, WRAPS.has(f) ? ((n % 65536) + 65536) % 65536 : edge(n, kind));
    at += SIZE[kind];
  }
  d.setUint8(at++, (m.st & 3) | (+m.out << 2) | (+m.left << 3) | (+m.gun << 4) | (+m.full << 5) | ((m.hk & 3) << 6));
  const place = (p: { x: number; y: number; z: number }) => {
    for (const v of [p.x, p.y, p.z]) {
      d.setInt16(at, edge(Math.round(v / PLACE), 'i16'));
      at += 2;
    }
  };
  const head = (kind: number, id: number, k: number) => {
    d.setUint8(at, kind);
    d.setUint16(at + 1, id);
    d.setUint8(at + 3, edge(u.k - k, 'u8')); // how long before this update, in ticks
    at += 4;
  };
  for (const s of u.shots) {
    head(SHOT, s.id, s.k);
    place(s);
    for (const v of [s.vx, s.vy, s.vz]) {
      d.setInt16(at, edge(Math.round(v / SPEED), 'i16'));
      at += 2;
    }
    d.setUint8(at++, s.paint);
  }
  for (const c of u.calls) {
    head(CALL, c.id, c.k);
    place(c);
    d.setUint8(at++, +c.out | (+c.own << 1));
  }
  return out;
}

/** Every whole update in a packet. Anything broken is left out. */
export function unpack(b: Uint8Array): Update[] {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), out: Update[] = [];
  let at = 0;
  try {
    while (at < b.length && d.getUint8(at) === UPDATE) {
      const k = d.getUint32(at + 4), u: Update = { gen: d.getUint8(at + 1), seq: d.getUint16(at + 2), k, point: d.getUint8(at + 8), clear: d.getUint8(at + 9) > 127, move: {} as Move, shots: [], calls: [] }, n = d.getUint8(at + 9) & 127;
      at += HEAD;
      for (const [f, by, kind] of MOVE) {
        (u.move[f] as number) = read(d, at, kind) * by;
        at += SIZE[kind];
      }
      const f = d.getUint8(at++);
      Object.assign(u.move, { st: f & 3, out: !!(f & 4), left: !!(f & 8), gun: !!(f & 16), full: !!(f & 32), hk: f >> 6 });
      if (u.move.a > Math.PI) u.move.a -= TAU;
      for (let i = 0; i < n; i++) {
        const kind = d.getUint8(at), e = { id: d.getUint16(at + 1), k: k - d.getUint8(at + 3), x: d.getInt16(at + 4) * PLACE, y: d.getInt16(at + 6) * PLACE, z: d.getInt16(at + 8) * PLACE };
        if (kind === SHOT) u.shots.push({ ...e, vx: d.getInt16(at + 10) * SPEED, vy: d.getInt16(at + 12) * SPEED, vz: d.getInt16(at + 14) * SPEED, paint: d.getUint8(at + 16) });
        else if (kind === CALL) u.calls.push({ ...e, out: !!(d.getUint8(at + 10) & 1), own: d.getUint8(at + 10) > 1 });
        else return out;
        at += kind === SHOT ? SHOTS : CALLS;
      }
      out.push(u);
    }
  } catch {
    // it ended in the middle of one
  }
  return out;
}

/* Everyone plays from the left end of their own screen, so the field is turned half a turn for what comes from the other phone. */
const spin = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: 150 - p.x, y: 120 - p.y });
export const turnedMove = (m: Move): Move => ({ ...spin(m), a: m.a > 0 ? m.a - Math.PI : m.a + Math.PI, lx: -m.lx, ly: -m.ly, vx: -m.vx, vy: -m.vy });
export const turnedShot = (s: Shot): Shot => ({ ...spin(s), vx: -s.vx, vy: -s.vy });
export const turnedCall = (c: Call): Call => spin(c);
