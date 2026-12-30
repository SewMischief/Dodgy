import * as THREE from 'three';
import { uiFont } from './font.ts';
import { canFlipOver, placedHeight } from './library.ts';
import { logoMiddle, logoSides, MAX_LOGOS, type LogoPic } from './logos.ts';
import { sideFacing } from './nameLabels.ts';
import { bunkerGeometry } from './scene3d.ts';
import type { BunkerType, Orientation } from './types.ts';

/**
 * Draws logos on bunkers as if they were painted on (Goldy, Dec 29). Every logo sits in one shared picture and every
 * painted logo in one mesh, so a field of them costs one extra draw, in Walk and in Play. Looks only.
 */

/** The size Goldy approved: this much vinyl for every logo ("Perfect", a 27.5 in wide fist), so wide ones aren't small. */
const AREA = (27.5 * 25) / 144;
const WIDEST = 3.5;
/** The shape is read on a grid this fine (feet), and each logo laid over it with this many squares each way. */
const STEP = 0.1;
const SQUARES = 10;
/** How far off the vinyl it's drawn, so the two never flicker. */
const LIFT = 0.035;

/** One side of a bunker, seen straight on: how far out the vinyl is at each spot, or 0 where it can't take a logo. */
interface Side {
  dir: [number, number];
  cols: number;
  rows: number;
  /** Feet from the middle to the first column. */
  left: number;
  /** A round one is measured around itself. This is its radius, or 0. */
  round: number;
  out: Float32Array;
  fits: Uint8Array;
}

function readSide(t: BunkerType, o: Orientation, g: THREE.BufferGeometry, dir: [number, number]): Side {
  const [dx, dz] = dir;
  const round = t.shape === 'cylinder' ? t.length / 2 : 0;
  // Temples and Doritos lean back, so a logo there leans with them. The mini wedge is round nearly everywhere.
  const lean = /temple|maya|dorito/.test(t.id) ? 0.5 : t.id === 'wedge' ? 0.6 : 0.72;
  const left = -3.4;
  const cols = Math.round((-left * 2) / STEP) + 1;
  const rows = Math.ceil(placedHeight(t, o) / STEP) + 1;
  const out = new Float32Array(cols * rows).fill(-99);
  const face = new Float32Array(cols * rows);
  const P = g.getAttribute('position');
  const n = g.index ? g.index.count : P.count;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const nor = new THREE.Vector3();
  const e = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    v.forEach((p, k) => p.fromBufferAttribute(P, g.index ? g.index.getX(i + k) : i + k));
    nor.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
    // Across this side, up, and out from the middle.
    const at = v.map((p) => {
      const across = p.x * dz - p.z * dx;
      const toward = p.x * dx + p.z * dz;
      return round ? [Math.atan2(across, toward) * round, p.y, Math.hypot(across, toward)] : [across, p.y, toward];
    });
    const s = at.map((a) => a[0]);
    const y = at.map((a) => a[1]);
    // The back of a round one, where one side's edge meets the other's.
    if (round && Math.max(...s) - Math.min(...s) > round * Math.PI) continue;
    const area = (s[1] - s[0]) * (y[2] - y[0]) - (s[2] - s[0]) * (y[1] - y[0]);
    if (Math.abs(area) < 1e-9) continue;
    const mid = (s[0] + s[1] + s[2]) / 3 / (round || 1);
    // Out from the middle at this spot: straight ahead, or on a round one, the way that spot faces.
    const ox = round ? dx * Math.cos(mid) + dz * Math.sin(mid) : dx;
    const oz = round ? dz * Math.cos(mid) - dx * Math.sin(mid) : dz;
    const facing = Math.abs(nor.x * ox + nor.z * oz);
    const c0 = Math.max(0, Math.ceil((Math.min(...s) - left) / STEP - 0.01));
    const c1 = Math.min(cols - 1, Math.floor((Math.max(...s) - left) / STEP + 0.01));
    const r0 = Math.max(0, Math.ceil(Math.min(...y) / STEP - 0.01));
    const r1 = Math.min(rows - 1, Math.floor(Math.max(...y) / STEP + 0.01));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const S = left + c * STEP;
        const Y = r * STEP;
        const b = ((S - s[0]) * (y[2] - y[0]) - (s[2] - s[0]) * (Y - y[0])) / area;
        const d = ((s[1] - s[0]) * (Y - y[0]) - (S - s[0]) * (y[1] - y[0])) / area;
        if (b < -1e-4 || d < -1e-4 || b + d > 1.0001) continue;
        const far = at[0][2] * (1 - b - d) + at[1][2] * b + at[2][2] * d;
        const k = r * cols + c;
        if (far <= out[k]) continue;
        out[k] = far;
        face[k] = facing;
      }
  }
  // A tiny facet at an odd angle in the middle of a flat side doesn't matter: most of the spots around it are fine.
  const ok = (k: number) => (face[k] >= lean ? 1 : 0);
  const fits = Uint8Array.from(face, (_, k) => {
    if (ok(k)) return 1;
    let near = 0;
    for (const r of [-cols, 0, cols]) for (const c of [-1, 0, 1]) near += ok(k + r + c);
    return out[k] > -9 && near >= 5 ? 1 : 0;
  });
  return { dir, cols, rows, left, round, out, fits };
}

const fitsAt = (d: Side, x0: number, x1: number, y0: number, y1: number, anywhere = false) => {
  const c0 = Math.round((x0 - d.left) / STEP);
  const c1 = Math.round((x1 - d.left) / STEP);
  const r0 = Math.round(y0 / STEP);
  const r1 = Math.round(y1 / STEP);
  // Clear of the ground too: a tall, thin logo gets smaller instead.
  if (c0 < 0 || r0 < 2 || c1 >= d.cols || r1 >= d.rows) return false;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (anywhere ? d.out[r * d.cols + c] < -9 : !d.fits[r * d.cols + c]) return false;
  return true;
};

/** A logo laid on one side of one bunker type, in the bunker's own frame. */
export interface Decal {
  /** Feet. */
  w: number;
  h: number;
  /** How far up its bottom edge is. */
  low: number;
  /** The way its side faces. */
  dir: [number, number];
  /** x, y, z for each corner of the squares, and which way it faces. */
  pos: Float32Array;
  nor: Float32Array;
}

function lay(t: BunkerType, o: Orientation, d: Side, aspect: number): Decal | null {
  const tall = placedHeight(t, o);
  const mid = tall * logoMiddle(t.id);
  const widest = (off: number) => {
    let w = Math.min(WIDEST, Math.sqrt(AREA * aspect));
    for (let i = 0; i < 30; i++, w *= 0.95) if (fitsAt(d, off - w / 2, off + w / 2, mid - w / aspect / 2, mid + w / aspect / 2)) return w;
    return 0;
  };
  let off = 0;
  let w = widest(0);
  if (/wedge/.test(t.id)) {
    // Away from the slope, toward the tall end, but only as far as a bigger logo needs.
    const reach = o === 'upright' ? 0.8 : t.id === 'wedge' ? 2.4 : 3.2;
    const up = (s: number) => (fitsAt(d, s, s, tall * 0.8, tall * 0.8) ? 1 : 0);
    const way = up(reach) - up(-reach);
    if (way)
      for (const s of [0.3, 0.6, 0.9, 1.2]) {
        const more = widest(s * way);
        if (more > w * 1.03) [w, off] = [more, s * way];
      }
  }
  return w ? drape(d, off, mid, w, w / aspect) : null;
}

/** Lays a picture over the vinyl: `off` feet across from the middle, and `mid` feet up. */
function drape(d: Side, off: number, mid: number, w: number, h: number): Decal {
  const N = SQUARES + 1;
  const pos = new Float32Array(N * N * 3);
  const nor = new Float32Array(N * N * 3);
  const [dx, dz] = d.dir;
  const spot = (s: number, y: number) => {
    const c = (s - d.left) / STEP;
    const r = y / STEP;
    const [c0, r0] = [Math.floor(c), Math.floor(r)];
    const [fc, fr] = [c - c0, r - r0];
    const q = (i: number, j: number) => d.out[Math.min(d.rows - 1, r0 + j) * d.cols + c0 + i];
    const far = (q(0, 0) * (1 - fc) + q(1, 0) * fc) * (1 - fr) + (q(0, 1) * (1 - fc) + q(1, 1) * fc) * fr + LIFT;
    const a = d.round ? s / d.round : 0;
    const along = d.round ? far * Math.cos(a) : far;
    const across = d.round ? far * Math.sin(a) : s;
    return new THREE.Vector3(dx * along + dz * across, y, dz * along - dx * across);
  };
  const e = 0.1;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const s = off + (i / SQUARES - 0.5) * w;
      const y = mid + (j / SQUARES - 0.5) * h;
      const k = (j * N + i) * 3;
      spot(s, y).toArray(pos, k);
      const right = spot(s + e / 2, y).sub(spot(s - e / 2, y));
      const up = spot(s, y + e / 2).sub(spot(s, y - e / 2));
      right.cross(up).normalize().toArray(nor, k);
    }
  return { w, h, low: mid - h / 2, dir: d.dir, pos, nor };
}

/**
 * A bunker's name, painted on like the logos (Goldy, Dec 29): under the logo on a side that wears one, else in the middle. One that doesn't fit the best
 * part of the vinyl gets smaller, down to half size. Past that it may run onto the curve.
 */
const NAME_TALL = 0.9;
function layName(t: BunkerType, o: Orientation, d: Side, aspect: number, under: number | undefined): Decal {
  const tall = placedHeight(t, o);
  const mid = tall * (/dorito|temple|maya/.test(t.id) ? 0.33 : t.shape === 'wall' ? 0.45 : 0.5);
  const most = Math.min(5.5, d.round ? d.round * 1.4 : 9);
  const biggest = Math.min(NAME_TALL, tall * 0.2, most / aspect);
  const at = (h: number) => (under === undefined ? mid : Math.max(0.25 + h / 2, under - 0.1 - h / 2));
  for (const [least, anywhere] of [[biggest * 0.5, false], [0.05, true]] as const)
    for (let h = biggest; h > least; h *= 0.94) if (fitsAt(d, (-h * aspect) / 2, (h * aspect) / 2, at(h) - h / 2, at(h) + h / 2, anywhere)) return drape(d, 0, at(h), h * aspect, h);
  return drape(d, 0, at(0.05), 0.05 * aspect, 0.05);
}
/** The sides a name goes on: all three of a Dorito's, the long sides of a long bunker, and the two ends of the rest, which face the two ends of the field. */
function nameDirs(t: BunkerType, g: THREE.BufferGeometry): Array<[number, number]> {
  if (t.shape === 'triangle') return [[-1, 0], [0.5, Math.sqrt(0.75)], [0.5, -Math.sqrt(0.75)]];
  const { min, max } = g.boundingBox!;
  return t.shape === 'beam' || max.x - min.x > (max.z - min.z) * 1.2 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
}

interface Pose { key: string; logos: Side[]; names: Side[] }
const poses = new Map<string, Pose>();
const decals = new Map<string, Decal[]>();
/** A bunker's sides, read once per type and pose. */
function poseOf(t: BunkerType, o: Orientation, over: boolean): Pose {
  const flipped = over && canFlipOver(t, o);
  const key = [t.id, o, t.length, t.width, t.height, t.topSize, t.model, flipped].join('|');
  let p = poses.get(key);
  if (!p) {
    const g = bunkerGeometry(t, o, flipped);
    const read = (dirs: Array<[number, number]>) => dirs.map((d) => readSide(t, o, g, d));
    poses.set(key, (p = { key, logos: read(logoSides(t.id, o)), names: read(nameDirs(t, g)) }));
    g.dispose();
  }
  return p;
}
/** The logo on each side it goes on. Worked out once per bunker type, pose, and logo shape, then copied to every bunker. */
export function logoDecals(t: BunkerType, o: Orientation, over: boolean, aspect: number): Decal[] {
  const pose = poseOf(t, o, over);
  const key = pose.key + '|' + aspect.toFixed(3);
  let out = decals.get(key);
  if (!out) decals.set(key, (out = pose.logos.map((d) => lay(t, o, d, aspect)).filter((d) => !!d)));
  return out;
}
/** The name on each side it goes on. `aspect` gives each side's, since the two ends of the field can have a name each; 0 leaves a side plain. */
export function nameDecals(t: BunkerType, o: Orientation, over: boolean, aspect: (dir: [number, number]) => number, logos: Decal[] = []): Decal[] {
  return poseOf(t, o, over).names.flatMap((d) => {
    const a = aspect(d.dir);
    return a ? [layName(t, o, d, a, logos.find((l) => l.dir[0] * d.dir[0] + l.dir[1] * d.dir[1] > 0.7)?.low)] : [];
  });
}

// ---- The shared picture ---------------------------------------------------------------------------

const SHEET = 1024;
/** Clear space around each logo, so a far-off one doesn't pick up its neighbor. */
const EDGE = 6;
/** How many logos fit side by side: one fills the picture, four get 512 px each, and sixteen get 256. */
export const perRow = (n: number) => (n > 9 ? 4 : n > 4 ? 3 : n > 1 ? 2 : 1);

/** Where the n-th of `count` logos goes in the picture: left, top, width, and height, 0 to 1. */
export function sheetSpot(n: number, count: number, aspect: number): [number, number, number, number] {
  const cell = SHEET / perRow(count);
  const room = cell - EDGE * 2;
  const w = aspect >= 1 ? room : room * aspect;
  const h = aspect >= 1 ? room / aspect : room;
  const left = (n % perRow(count)) * cell + (cell - w) / 2;
  const top = Math.floor(n / perRow(count)) * cell + (cell - h) / 2;
  return [left / SHEET, top / SHEET, w / SHEET, h / SHEET];
}

const loadPic = (url: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const i = new Image();
    i.onload = () => done(i);
    // One that won't open is left out. Its bunkers stay plain.
    i.onerror = () => done(null);
    i.src = url;
  });

/** The names' part of the picture, under the logos: how tall it is, and where each name goes in it. All in px. */
export interface NameSheet {
  tall: number;
  spots: Map<string, [left: number, top: number, w: number, h: number]>;
}
const NO_NAMES: NameSheet = { tall: 0, spots: new Map() };
const LETTERS = 76;
const nameFont = () => `800 ${LETTERS}px ${uiFont()}`;
/** Lines the names up in rows. `wide` measures one. A very long one is squeezed. */
export function nameSheet(texts: string[], wide: (text: string) => number): NameSheet {
  const spots: NameSheet['spots'] = new Map();
  let [x, y] = [EDGE, EDGE];
  for (const text of texts) {
    const w = Math.min(SHEET - EDGE * 2, Math.ceil(wide(text)) + 20);
    if (x + w > SHEET - EDGE) [x, y] = [EDGE, y + LETTERS + EDGE * 2];
    spots.set(text, [x, y, w, LETTERS]);
    x += w + EDGE * 2;
  }
  return { tall: texts.length ? y + LETTERS + EDGE : 0, spots };
}
/** White with a black outline (Goldy's BW-L, Dec 29), so it reads on any color. */
function drawNames(x: CanvasRenderingContext2D, names: NameSheet, from: number) {
  x.font = nameFont();
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.lineJoin = 'round';
  x.lineWidth = 16;
  x.strokeStyle = '#0c0c0c';
  x.fillStyle = '#f2ede2';
  for (const [text, [left, top, w, h]] of names.spots) {
    const at = [text, left + w / 2, from + top + h - 11, w - 18] as const;
    x.strokeText(...at);
    x.fillText(...at);
  }
}

/** Puts the logos and names in one picture. Returns the logos that opened. */
async function drawSheet(c: HTMLCanvasElement, pics: LogoPic[], names: NameSheet): Promise<Set<string>> {
  const imgs = await Promise.all(pics.map((p) => loadPic(p.url)));
  const logos = pics.length ? SHEET : 0;
  c.width = SHEET;
  c.height = logos + names.tall;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  imgs.forEach((img, i) => {
    if (!img) return;
    const [l, t, w, h] = sheetSpot(i, pics.length, pics[i].w / pics[i].h).map((v) => v * SHEET);
    x.drawImage(img, l, t, w, h);
  });
  drawNames(x, names, logos);
  return new Set(pics.filter((_, i) => imgs[i]).map((p) => p.id));
}

// ---- The one mesh ---------------------------------------------------------------------------------

/** One bunker with something painted on it. `at` puts its own frame on the field, and is read again whenever it moves. */
export interface Wearer {
  t: BunkerType;
  o: Orientation;
  over: boolean;
  logo?: string;
  /** Its name as seen from each end of the field, or ''. */
  name?: (side: 1 | 2) => string;
  at: THREE.Matrix4;
}

/** The end of the field a side of a bunker looks toward. */
const endOf = (at: THREE.Matrix4, [x, z]: [number, number]) => sideFacing(at.elements[0] * x + at.elements[8] * z);
const nameOn = (b: Wearer, dir: [number, number]) => b.name?.(endOf(b.at, dir)) ?? '';

/** Every painted logo and name as one shape. */
export function logoGeometry(list: Wearer[], pics: LogoPic[], names: NameSheet = NO_NAMES): THREE.BufferGeometry & { follow: () => boolean } {
  const parts: Array<{ d: Decal; at: THREE.Matrix4; was: THREE.Matrix4; from: number }> = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const N = SQUARES + 1;
  let count = 0;
  const logoTall = pics.length ? SHEET : 0;
  const tall = logoTall + names.tall;
  for (const b of list) {
    // A flipped bunker is mirrored, so what's painted on it is mirrored back to read the right way.
    const mirrored = b.at.determinant() < 0;
    const n = pics.findIndex((p) => p.id === b.logo);
    const aspect = n < 0 ? 1 : pics[n].w / pics[n].h;
    const logos = n < 0 ? [] : logoDecals(b.t, b.o, b.over, aspect);
    const spot = (text: string) => names.spots.get(text);
    const painted = [
      ...logos.map((d) => ({ d, at: sheetSpot(n, pics.length, aspect).map((v) => v * SHEET) })),
      ...(b.name ? nameDecals(b.t, b.o, b.over, (dir) => { const s = spot(nameOn(b, dir)); return s ? s[2] / s[3] : 0; }, logos) : []).map((d) => {
        const [l, t, w, h] = spot(nameOn(b, d.dir))!;
        return { d, at: [l, logoTall + t, w, h] };
      }),
    ];
    for (const { d, at } of painted) {
      const [left, top, w, h] = [at[0] / SHEET, at[1] / tall, at[2] / SHEET, at[3] / tall];
      parts.push({ d, at: b.at, was: new THREE.Matrix4().makeScale(0, 0, 0), from: count });
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) uv.push(left + ((mirrored ? SQUARES - i : i) / SQUARES) * w, 1 - top - (1 - j / SQUARES) * h);
      for (let j = 0; j < SQUARES; j++)
        for (let i = 0; i < SQUARES; i++) {
          const a = count + j * N + i;
          if (mirrored) idx.push(a, a + N + 1, a + 1, a, a + N, a + N + 1);
          else idx.push(a, a + 1, a + N + 1, a, a + N + 1, a + N);
        }
      count += N * N;
    }
  }
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const v = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  /** Moves the logos of any bunker that moved. True when one did. */
  const follow = () => {
    let any = false;
    for (const p of parts) {
      if (p.was.equals(p.at)) continue;
      any = true;
      p.was.copy(p.at);
      turn.getNormalMatrix(p.at);
      for (let i = 0; i < N * N; i++) {
        v.fromArray(p.d.pos, i * 3).applyMatrix4(p.at).toArray(pos.array, (p.from + i) * 3);
        v.fromArray(p.d.nor, i * 3).applyMatrix3(turn).normalize().toArray(nor.array, (p.from + i) * 3);
      }
    }
    if (any) pos.needsUpdate = nor.needsUpdate = true;
    return any;
  };
  const g = Object.assign(new THREE.BufferGeometry(), { follow });
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  follow();
  return g;
}

/** Its clear parts are skipped before any lighting is worked out. Pulled just in front of the vinyl, but behind paint marks (game.js pulls those further). */
export const LOGO_LOOK = { transparent: true, alphaTest: 0.01, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 };

export interface LogoLayer {
  /** Paints these, and takes the old ones off. An empty list just clears it. */
  set: (list: Wearer[], pics: LogoPic[]) => Promise<void>;
  follow: () => boolean;
  dispose: () => void;
}

/** The logos in one 3D view. The picture is drawn again only when the logos themselves change, not when bunkers do. */
export function logoLayer(scene: THREE.Object3D, mat: THREE.MeshStandardMaterial, onReady: () => void): LogoLayer {
  Object.assign(mat, LOGO_LOOK);
  let mesh: THREE.Mesh<ReturnType<typeof logoGeometry>> | null = null;
  let drawn = '';
  let opened = new Set<string>();
  let turn = 0;
  let pen: CanvasRenderingContext2D | null = null;
  const clear = () => {
    if (mesh) scene.remove(mesh);
    mesh?.geometry.dispose();
    mesh = null;
  };
  return {
    async set(list, all) {
      const mine = ++turn;
      const used = new Set(list.map((b) => b.logo));
      const texts = [...new Set(list.flatMap((b) => (b.name ? [b.name(1), b.name(2)] : [])))].filter(Boolean).sort();
      if (texts.length) {
        await document.fonts?.load(nameFont(), texts.join('')).catch(() => {});
        if (mine !== turn) return;
      }
      pen ??= document.createElement('canvas').getContext('2d')!;
      pen.font = nameFont();
      const names = nameSheet(texts, (text) => pen!.measureText(text).width);
      const pics = all.filter((p) => used.has(p.id)).slice(0, MAX_LOGOS);
      const key = JSON.stringify([pics.map((p) => p.id + p.url.length), texts, nameFont()]);
      if ((pics.length || texts.length) && key !== drawn) {
        const c = document.createElement('canvas');
        const ok = await drawSheet(c, pics, names);
        if (mine !== turn) return;
        const map = new THREE.CanvasTexture(c);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
        mat.map?.dispose();
        mat.map = map;
        mat.needsUpdate = true;
        drawn = key;
        opened = ok;
      }
      clear();
      const worn = list.map((b) => (b.logo && !opened.has(b.logo) ? { ...b, logo: undefined } : b)).filter((b) => b.logo || b.name);
      const g = logoGeometry(worn, pics, names);
      if (g.index!.count) {
        mesh = new THREE.Mesh(g, mat);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
      }
      onReady();
    },
    follow: () => !!mesh && mesh.geometry.follow(),
    dispose: () => {
      turn++;
      clear();
      mat.map?.dispose();
      mat.dispose();
    },
  };
}
