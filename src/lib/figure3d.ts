import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { POSE_CYCLE, eyeFor, type Pose } from './pose.ts';

export { POSE_CYCLE, POSE_NAME, eyeFor, type Pose } from './pose.ts';

/**
 * The paintball player: goggle mask, headwrap, jersey, padded pants, pod pack, cleats, and marker, in four stances.
 * Built from code (no file to load) and merged into two meshes with painted-on colors, so a whole player costs two
 * draws. Drawn for a 6 ft person facing +x (their right hand is +z), then scaled.
 */

/** One material for every player; the colors are in the shapes. */
export const SUIT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const HIT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

/** Our blue. */
export const TEAM_BLUE = 0x2f7de1;
/** Their red. */
export const TEAM_RED = 0xd8232f;

const Z = new THREE.Vector3(0, 0, 1);

type P3 = readonly [number, number, number];
type Paint = THREE.Color | ((along: number, around: number) => THREE.Color);

const v3 = (p: P3) => new THREE.Vector3(p[0], p[1], p[2]);
const DARK = new THREE.Color(0x1b1f27);
const PANTS = new THREE.Color(0x2a303c);
const PAD = new THREE.Color(0x12151b);
const GRAY = new THREE.Color(0x59616e);
const WHITE = new THREE.Color(0xe9edf2);
const POD = new THREE.Color(0x3a4250);
const LENS = new THREE.Color(0xff9a2b);
const LENS_LOW = new THREE.Color(0xb23a5e);

/** Paints a plain shape one color, and drops what merging doesn't need. */
function painted(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/**
 * A rounded, bending tube through `path`: sleeves, trouser legs, and the body. `size` gives [half width, half depth]
 * at each path point, with the width along `side`. `folds` adds soft cloth creases.
 */
function tube(path: THREE.Vector3[], size: Array<[number, number]>, side: THREE.Vector3, paint: Paint, folds = 0, rings = 18, around = 14): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const last = path.length - 1;
  const p = new THREE.Vector3();
  const w = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    curve.getPoint(t, p);
    const dir = curve.getTangent(t);
    w.copy(side).addScaledVector(dir, -side.dot(dir)).normalize();
    d.crossVectors(dir, w);
    const k = Math.min(last - 1, Math.floor(t * last));
    const f = THREE.MathUtils.smoothstep(t * last - k, 0, 1);
    // Rounded ends.
    const end = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(t, 1 - t) / 0.07, 2) * (Math.min(t, 1 - t) < 0.07 ? 1 : 0))) + 0.2);
    const a = THREE.MathUtils.lerp(size[k][0], size[k + 1][0], f) * end;
    const b = THREE.MathUtils.lerp(size[k][1], size[k + 1][1], f) * end;
    for (let j = 0; j < around; j++) {
      const q = (j / around) * Math.PI * 2;
      const crease = 1 + folds * Math.sin(t * 34 + Math.sin(q * 2) * 1.6) * (0.5 + 0.5 * Math.sin(q + t * 9));
      const x = Math.cos(q) * a * crease;
      const y = Math.sin(q) * b * crease;
      pos.push(p.x + w.x * x + d.x * y, p.y + w.y * x + d.y * y, p.z + w.z * x + d.z * y);
      const c = typeof paint === 'function' ? paint(t, q) : paint;
      col.push(c.r, c.g, c.b);
      if (i < rings) {
        const j2 = (j + 1) % around;
        const A = i * around + j, B = i * around + j2, C = A + around, D = B + around;
        idx.push(A, B, C, B, D, C);
      }
    }
  }
  // Close both ends.
  for (const i of [0, rings]) {
    curve.getPoint(i / rings, p);
    const n = pos.length / 3;
    pos.push(p.x, p.y, p.z);
    const s = i * around * 3;
    col.push(col[s], col[s + 1], col[s + 2]);
    for (let j = 0; j < around; j++) {
      const A = i * around + j, B = i * around + ((j + 1) % around);
      if (i) idx.push(n, A, B);
      else idx.push(n, B, A);
    }
  }
  const g = new THREE.BufferGeometry();
  // How the points are laid out, for hanging it on a skeleton.
  g.userData = { rings, around };
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Where a knee or elbow goes: two bones of length a and b from `from` to `to`, bending toward `pole`. */
export function joint(from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): THREE.Vector3 {
  const dir = to.clone().sub(from);
  const len = Math.min(dir.length(), (a + b) * 0.995);
  dir.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return from.clone().addScaledVector(dir, x).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - x * x)));
}

/**
 * Head in a goggle mask, centered on the eyes and facing +x: one rounded shape pushed out at the jaw and brim and
 * painted by direction (lens, frame, vents, headwrap), plus a visor and the wrap's two tails.
 */
function headGeometry(team: THREE.Color): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 36, 28);
  g.deleteAttribute('uv');
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const d = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const front = THREE.MathUtils.smoothstep(d.x, 0.05, 0.75);
    const up = d.y;
    const lens = d.x > 0.3 && up > -0.24 && up < 0.36;
    const frame = d.x > 0.2 && up > -0.34 && up < 0.46;
    const mask = d.x > -0.12 && up <= 0.46;
    let r = 1;
    if (mask) r += 0.1;
    if (frame && !lens) r += 0.05;
    // The jaw piece: juts forward and down over the mouth.
    r += front * 0.26 * THREE.MathUtils.smoothstep(-up, 0.18, 0.5) * (1 - THREE.MathUtils.smoothstep(-up, 0.72, 1));
    pos.setXYZ(i, d.x * r * 0.43, 0.02 + d.y * r * (up > 0 ? 0.42 : 0.47), d.z * r * 0.37);
    if (lens) c.copy(LENS_LOW).lerp(LENS, THREE.MathUtils.clamp((up + 0.24) / 0.5, 0, 1));
    else if (frame) c.copy(PAD);
    else if (mask) c.copy(Math.abs(d.z) < 0.5 && up < -0.42 && Math.sin(up * 40) > 0.1 ? PAD : Math.abs(d.z) > 0.72 && up < 0.1 ? GRAY : DARK);
    else c.copy(up > -0.3 ? team : DARK);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const visor = painted(new THREE.CylinderGeometry(0.36, 0.38, 0.035, 18, 1, false, 0.25, Math.PI - 0.5), PAD);
  visor.scale(1.05, 1, 1).rotateZ(-0.12).translate(0.22, 0.2, 0);
  const tail = (z: number, drop: number) => tube([v3([-0.36, 0.08, z * 0.3]), v3([-0.52, 0.0, z]), v3([-0.62, -drop, z * 1.6])], [[0.05, 0.03], [0.07, 0.02], [0.05, 0.015]], new THREE.Vector3(0, 0, 1), team, 0, 6, 6);
  return merge([g, visor, tail(0.07, 0.3), tail(-0.05, 0.38)]);
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(list)!;
  for (const g of list) g.dispose();
  return out;
}

/** A paintball marker: body, barrel, loader on top, and air tank out the back. Points along +x, held at the grip (0, 0, 0). */
export function markerGeometry(team: THREE.Color): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, c: THREE.Color, tilt = 0) => painted(new THREE.BoxGeometry(w, h, d), c).rotateZ(tilt).translate(x, y, 0);
  const rod = (r1: number, r2: number, len: number, x: number, y: number, c: THREE.Color) => painted(new THREE.CylinderGeometry(r2, r1, len, 12), c).rotateZ(-Math.PI / 2).translate(x, y, 0);
  const ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, c: THREE.Color) => painted(new THREE.SphereGeometry(r, 14, 10), c).scale(sx, sy, sz).translate(x, y, 0);
  return merge([
    box(0.86, 0.22, 0.15, 0.2, 0.19, team), // body
    box(0.42, 0.09, 0.12, 0.02, 0.32, DARK),
    box(0.14, 0.36, 0.12, -0.04, -0.03, DARK, 0.2), // grip
    box(0.3, 0.05, 0.08, 0.13, -0.1, DARK), // trigger guard
    box(0.12, 0.3, 0.12, 0.46, 0, DARK), // front grip
    rod(0.07, 0.055, 0.5, 0.86, 0.2, PAD), // barrel
    rod(0.05, 0.05, 0.3, 1.25, 0.2, GRAY),
    box(0.14, 0.12, 0.12, 0.24, 0.34, DARK), // feed neck
    ball(0.25, 1.5, 0.95, 0.85, 0.1, 0.58, PAD), // loader
    ball(0.2, 1.45, 0.55, 0.85, 0.08, 0.74, team),
    rod(0.07, 0.07, 0.16, -0.24, 0.07, GRAY),
    rod(0.18, 0.18, 0.46, -0.52, 0.07, DARK), // air tank
    ball(0.18, 0.75, 1, 1, -0.75, 0.07, team),
    ball(0.18, 0.75, 1, 1, -0.29, 0.07, DARK),
  ]);
}

/** The pod pack: a belt low on the back with four pods standing in it. `at` places a point up the spine, out from the chest, and to the right. */
function packGeometry(team: THREE.Color, at: (up: number, out: number, right?: number) => THREE.Vector3): THREE.BufferGeometry {
  const parts = [tube([at(0.22, -0.02), at(0.45, -0.02)], [[0.64, 0.5], [0.63, 0.5]], Z, PAD, 0, 5, 20)];
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.25;
    const back = -0.56 + Math.abs(z) * 0.22;
    parts.push(podTube(team, at(-0.02, back - 0.06, z), at(0.7, back, z)));
  }
  return merge(parts);
}

const podTube = (team: THREE.Color, foot: THREE.Vector3, lid: THREE.Vector3) => tube([foot, lid], [[0.115, 0.115], [0.115, 0.115]], Z, (t) => (t > 0.84 ? team : POD), 0, 12, 12);
/** One pod upside down with its lid end at (0, 0, 0), for pouring into the loader. */
export const podGeometry = (team: THREE.Color) => podTube(team, new THREE.Vector3(-0.2, 0.69, 0), new THREE.Vector3(0, 0, 0));

/** How a player holds themselves in one stance, in feet for a 6 ft person. Left foot forward, right-handed. */
export interface Stance {
  hips: P3;
  neck: P3;
  /** The eyes, forward of the feet (their height is eyeFor's). */
  eyeX: number;
  ankleL: P3;
  ankleR: P3;
  kneeL: P3;
  kneeR: P3;
  toeL: P3;
  toeR: P3;
  /** The marker's grip. */
  gun: P3;
  elbowL: P3;
  elbowR: P3;
}

/** The barrel tip, from the marker's grip. */
export const MUZZLE: P3 = [1.4, 0.2, 0];

export const STANCE: Record<Pose, Stance> = {
  standing: {
    hips: [-0.12, 3.02, 0], neck: [0.12, 5.02, 0], eyeX: 0.3,
    ankleL: [0.5, 0.32, -0.42], ankleR: [-0.7, 0.32, 0.45], kneeL: [1, 0, -0.25], kneeR: [1, 0, 0.35], toeL: [1, 0, -0.15], toeR: [0.85, 0, 0.5],
    gun: [1.12, 4.78, 0.24], elbowL: [0.1, -1, -0.5], elbowR: [-0.3, -0.8, 0.8],
  },
  crouch: {
    hips: [-0.55, 2.12, 0], neck: [0.32, 3.94, 0], eyeX: 0.62,
    ankleL: [0.75, 0.32, -0.55], ankleR: [-1.0, 0.36, 0.62], kneeL: [1, 0.2, -0.3], kneeR: [1, 0, 0.6], toeL: [1, 0, -0.2], toeR: [0.85, -0.1, 0.55],
    gun: [1.4, 3.72, 0.24], elbowL: [0.1, -1, -0.5], elbowR: [-0.3, -0.8, 0.9],
  },
  kneeling: {
    hips: [-0.45, 1.47, 0.05], neck: [0.14, 3.08, 0], eyeX: 0.4,
    ankleL: [0.95, 0.32, -0.45], ankleR: [-1.05, 0.36, 0.45], kneeL: [0.4, 1, -0.1], kneeR: [1, -0.6, 0.2], toeL: [1, 0, -0.15], toeR: [-1, -0.2, 0.05],
    gun: [1.22, 2.84, 0.24], elbowL: [0.1, -1, -0.5], elbowR: [-0.3, -0.8, 0.8],
  },
  prone: {
    hips: [-1.62, 0.42, 0], neck: [0.08, 0.68, 0], eyeX: 0.36,
    ankleL: [-4.35, 0.28, -0.6], ankleR: [-4.2, 0.28, 0.85], kneeL: [0.2, 0.2, -1], kneeR: [0.4, 0.1, 1], toeL: [-0.7, -0.1, -0.7], toeR: [-0.7, -0.1, 0.7],
    gun: [1.2, 0.42, 0.24], elbowL: [0, -0.4, -1], elbowR: [-0.2, -0.3, 1],
  },
};

/** Where a body's joints are (pairs are left, right), in feet for a 6 ft person facing +x. */
export interface Joints {
  hips: THREE.Vector3;
  neck: THREE.Vector3;
  eye: THREE.Vector3;
  shoulder: Pair;
  elbow: Pair;
  hand: Pair;
  hip: Pair;
  knee: Pair;
  ankle: Pair;
  /** The way each foot points. */
  toe: Pair;
}
type Pair = [THREE.Vector3, THREE.Vector3];

/** What a piece of the outfit covers. `t` in its rings runs from the hip, shoulder, or waist down the part. */
export type Part = 'pelvis' | 'torso' | 'neck' | 'head' | 'pack' | 'legL' | 'legR' | 'shoeL' | 'shoeR' | 'armL' | 'armR' | 'gloveL' | 'gloveR';
export interface Piece {
  part: Part;
  geo: THREE.BufferGeometry;
}

/** Dresses a body: every piece of the player but the marker. The still figure and the animated player both use it. */
export function outfit(J: Joints, team: THREE.Color): Piece[] {
  const { hips, neck, eye } = J;
  const spine = neck.clone().sub(hips).normalize();
  const chestOut = new THREE.Vector3().crossVectors(spine, Z).normalize(); // the way the chest faces
  const at = (up: number, out: number, z = 0) => hips.clone().addScaledVector(spine, up).addScaledVector(chestOut, out).add(new THREE.Vector3(0, 0, z));
  const len = neck.distanceTo(hips);
  const mid = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
  const out: Piece[] = [];
  const add = (part: Part, geo: THREE.BufferGeometry) => out.push({ part, geo });

  // Pants: baggy at the thigh, a dark padded knee, gathered at the ankle, with a team stripe down the outside.
  for (const k of [0, 1]) {
    const side = k ? 1 : -1;
    const hip = J.hip[k], knee = J.knee[k], ankle = J.ankle[k];
    add(k ? 'legR' : 'legL', tube(
      [hip, mid(hip, knee, 0.45), knee, mid(knee, ankle, 0.45), ankle.clone().lerp(knee, 0.04)],
      [[0.34, 0.38], [0.36, 0.4], [0.29, 0.31], [0.29, 0.32], [0.17, 0.19]],
      Z,
      (t, q) => (t > 0.42 && t < 0.62 && Math.sin(q) * 1 < -0.1 ? PAD : Math.cos(q) * side > 0.86 && t < 0.86 ? team : t > 0.93 ? DARK : PANTS),
      0.05, 24, 16,
    ));
    // Cleat: heel to toe, with a white sole.
    const toe = J.toe[k].clone().normalize();
    const down = new THREE.Vector3(0, -1, 0).addScaledVector(toe, toe.y).normalize();
    // Kneeling or lying, the foot trails behind with its sole up.
    if (toe.x < 0) down.negate();
    const across = new THREE.Vector3().crossVectors(toe, down).normalize();
    const foot = (f: number, dn: number) => ankle.clone().addScaledVector(toe, f).addScaledVector(down, dn);
    add(k ? 'shoeR' : 'shoeL', tube([foot(-0.2, 0.1), foot(0.1, 0.1), foot(0.42, 0.15), foot(0.72, 0.19)], [[0.13, 0.17], [0.15, 0.17], [0.18, 0.13], [0.13, 0.08]], across, DARK, 0, 10, 10));
    add(k ? 'shoeR' : 'shoeL', tube([foot(-0.22, 0.25), foot(0.25, 0.25), foot(0.74, 0.25)], [[0.14, 0.05], [0.16, 0.05], [0.13, 0.05]], across, WHITE, 0, 8, 10));
  }
  add('pelvis', tube([at(-0.28, 0), at(0, 0), at(0.3, 0)], [[0.42, 0.33], [0.52, 0.38], [0.47, 0.36]], Z, PANTS, 0.02, 8, 16));

  // Jersey: long and loose, dark side panels and shoulders.
  add('torso', tube(
    [at(0.1, 0), at(len * 0.3, 0.03), at(len * 0.62, 0.05), at(len * 0.86, 0), at(len * 1.0, 0.0)],
    [[0.6, 0.46], [0.58, 0.45], [0.68, 0.47], [0.64, 0.4], [0.26, 0.25]],
    Z,
    (t, q) => (Math.abs(Math.cos(q)) > 0.82 && t < 0.72 ? DARK : t > 0.9 ? DARK : t > 0.6 && t < 0.66 ? WHITE : team),
    0.035, 24, 20,
  ));
  // Neck
  add('neck', tube([at(len * 0.94, 0), eye.clone().add(new THREE.Vector3(-0.14, -0.2, 0))], [[0.22, 0.22], [0.2, 0.21]], Z, DARK, 0, 4, 10));
  add('head', headGeometry(team).rotateX(0.12).translate(eye.x - 0.12, eye.y - 0.03, eye.z));

  add('pack', packGeometry(team, at));

  // Arms: sleeves to the wrist, gloves on the grip and the front of the marker.
  for (const k of [0, 1]) {
    const side = k ? 1 : -1;
    const shoulder = J.shoulder[k], elbow = J.elbow[k], hand = J.hand[k];
    const wrist = hand.clone().lerp(elbow, 0.2);
    add(k ? 'armR' : 'armL', tube(
      [shoulder.clone().add(new THREE.Vector3(0, 0.02, -side * 0.24)), shoulder.clone().lerp(elbow, 0.4), elbow, elbow.clone().lerp(wrist, 0.5), wrist],
      [[0.2, 0.2], [0.27, 0.29], [0.22, 0.23], [0.19, 0.2], [0.13, 0.13]],
      Z,
      (t) => (t > 0.46 && t < 0.62 ? PAD : t > 0.3 && t < 0.36 ? WHITE : team),
      0.05, 20, 12,
    ));
    add(k ? 'gloveR' : 'gloveL', tube([wrist.clone().lerp(elbow, 0.08), hand.clone().lerp(wrist, 0.35), hand.clone().addScaledVector(hand.clone().sub(elbow).normalize(), 0.08)], [[0.12, 0.12], [0.14, 0.14], [0.12, 0.13]], Z, PAD, 0, 8, 10));
  }
  return out;
}

/** Where the hands go on the marker, from its grip: the front grip (left) and the trigger (right). */
export const HOLD: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(0.46, -0.04, -0.03), new THREE.Vector3(-0.03, -0.03, 0.02)];

/** Where your own elbows are (left, then right), just off the bottom of the view. */
export const VIEW_ELBOWS: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(-0.5, -0.95, -0.62), new THREE.Vector3(-1.05, -0.7, 0.3)];

/** Your own arms (left, then right), as you see them holding the marker: sleeves from the elbow, and gloves. From the marker's grip, like HOLD. */
export function viewArmsGeometry(team: THREE.Color): THREE.BufferGeometry[] {
  return VIEW_ELBOWS.map((elbow, k) => {
    const hand = HOLD[k];
    const wrist = hand.clone().lerp(elbow, 0.2);
    return merge([
      tube([elbow, elbow.clone().lerp(wrist, 0.5), wrist], [[0.24, 0.24], [0.2, 0.21], [0.13, 0.13]], Z, (t) => (t > 0.56 && t < 0.68 ? WHITE : team), 0.05, 16, 14),
      tube([wrist.clone().lerp(elbow, 0.08), hand.clone().lerp(wrist, 0.35), hand.clone().addScaledVector(hand.clone().sub(elbow).normalize(), 0.08)], [[0.12, 0.12], [0.14, 0.14], [0.12, 0.13]], Z, PAD, 0, 8, 12),
    ]);
  });
}

function jointsFor(pose: Pose): Joints {
  const S = STANCE[pose];
  const hips = v3(S.hips);
  const neck = v3(S.neck);
  const gun = v3(S.gun);
  const pair = (f: (side: number, k: 0 | 1) => THREE.Vector3): Pair => [f(-1, 0), f(1, 1)];
  const hip = pair((side) => hips.clone().add(new THREE.Vector3(0, 0, side * 0.27)));
  const ankle: Pair = [v3(S.ankleL), v3(S.ankleR)];
  const shoulder = pair((side) => hips.clone().lerp(neck, 0.84).add(new THREE.Vector3(0, 0, side * 0.6)));
  const hand = pair((_, k) => gun.clone().add(HOLD[k]));
  return {
    hips, neck, hip, ankle, shoulder, hand,
    // The eyes sit at the height sight lines and shots use for this stance.
    eye: new THREE.Vector3(S.eyeX, eyeFor(6, pose), 0.04),
    knee: pair((_, k) => joint(hip[k], ankle[k], 1.45, 1.42, v3(k ? S.kneeR : S.kneeL))),
    elbow: pair((_, k) => joint(shoulder[k], hand[k], 1.02, 1.02, v3(k ? S.elbowR : S.elbowL))),
    toe: [v3(S.toeL), v3(S.toeR)],
  };
}

/** A player h feet tall in one stance, facing +x (down the field from the left end). */
export function makeFigure(h: number, pose: Pose, color = TEAM_BLUE): THREE.Group {
  const g = new THREE.Group();
  const s = h / 6;
  const team = new THREE.Color(color);
  const pieces = outfit(jointsFor(pose), team);
  const isLeg = (p: Piece) => /^(leg|shoe|pelvis)/.test(p.part);
  const add = (geo: THREE.BufferGeometry, name: string) => {
    const m = new THREE.Mesh(geo.scale(s, s, s), SUIT);
    m.name = name;
    m.castShadow = true;
    g.add(m);
  };
  add(merge(pieces.filter(isLeg).map((p) => p.geo)), 'legs');
  add(merge(pieces.filter((p) => !isLeg(p)).map((p) => p.geo)), 'upper');
  add(markerGeometry(team), 'marker');
  g.getObjectByName('marker')!.position.fromArray(STANCE[pose].gun).multiplyScalar(s);
  // Invisible, finger-sized grab area so the player is easy to pick up.
  const hitH = pose === 'prone' ? 1.6 * s : pose === 'standing' ? 6 * s : 4.8 * s;
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(pose === 'prone' ? 2.6 * s : 1.6 * s, pose === 'prone' ? 2.6 * s : 1.6 * s, hitH, 12), HIT);
  hit.position.y = hitH / 2;
  hit.name = 'hit';
  g.add(hit);
  return g;
}

/** The stance whose marker (`gun`) or chest is nearest this height, for a 6 ft person. */
export function poseAt(height: number, part: 'gun' | 'chest'): Pose {
  const up = (p: Pose) => (part === 'gun' ? STANCE[p].gun[1] + MUZZLE[1] : THREE.MathUtils.lerp(STANCE[p].hips[1], STANCE[p].neck[1], 0.65));
  return POSE_CYCLE.reduce((a, b) => (Math.abs(up(b) - height) < Math.abs(up(a) - height) ? b : a));
}

export function disposeFigure(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
}
