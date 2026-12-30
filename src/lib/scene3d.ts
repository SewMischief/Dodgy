import { uiFont } from './font';
import { wearBunker, WORN_FRAGMENT, WORN_FRAGMENT_HEAD, WORN_VERTEX, WORN_VERTEX_HEAD } from './wear';
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { modelGeometry } from './models3d';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { look } from './look';
import { FIELD_PAD, outerGround } from './outerGround';
import type { BunkerType, Layout, Mark, MarkLayer, Orientation, PlacedBunker, SunSpot, Zone } from './types';
import { logoMiddle, logoSides } from './logos';
import { GUN_HEIGHT, layerInfo, markHeights } from './marks';
import { CONE_EDGE, CONE_MID, SLOW_NOTE, WIND_COLOR, heatMap, shooters, slowText, type LaneLook } from './laneLook';
import { laneAz, windLane, windNote } from '../weather/windLane';
import { OVAL_HALF, ballColor, ballsOn } from '../physics/stream';
import { STD_PAINT, laneFlight, slowAt, type LaneFlight } from '../physics/lanes';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { canFlipOver, colorsOf, NXL_BLUE, NXL_RED, palette, sideProfile, standsOnSide, trianglePts, typeById } from './library';
import { labelText, nameFor, sideFacing, type NameSide } from './nameLabels';

// 3D world: 1 unit = 1 foot. Field center at the origin. Field x -> world x, field y -> world z.
export const toWorld = (x: number, y: number) => new THREE.Vector3(x - FIELD_LENGTH / 2, 0, y - FIELD_WIDTH / 2);

// Bunkers are bags of air: every corner is rounded. Each shape is built as the hull of small
// spheres sitting inside its corners, which gives soft edges everywhere and keeps the outside
// size equal to the library numbers.
const SPHERE_DIRS: THREE.Vector3[] = (() => {
  const ico = new THREE.IcosahedronGeometry(1, 3);
  const pos = ico.getAttribute('position');
  const seen = new Set<string>();
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(v);
    }
  }
  ico.dispose();
  return out;
})();

/**
 * Corner roundness in feet. Real bunkers (Goldy's pro-field photos) keep clear, true shapes with
 * soft seams, so edges are rounded only a little: never more than about 8 inches.
 */
function roundness(...dims: number[]): number {
  return Math.min(0.85, Math.min(...dims) * 0.2);
}

/** Hull of small spheres in the corners. `r` can be one radius or one per corner (sharp tips). */
function roundedHull(corners: THREE.Vector3[], r: number | number[]): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  corners.forEach((c, i) => {
    const ri = Array.isArray(r) ? r[i] : r;
    for (const d of SPHERE_DIRS) pts.push(c.clone().addScaledVector(d, ri));
  });
  const hull = new ConvexGeometry(pts);
  hull.deleteAttribute('normal');
  hull.deleteAttribute('uv');
  const g = mergeVertices(hull, 1e-4);
  hull.dispose();
  g.computeVertexNormals();
  return g;
}

/** Splits long flat triangles so the faces can puff out smoothly. */
function subdivide(g: THREE.BufferGeometry, maxEdge: number): THREE.BufferGeometry {
  let geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  for (let pass = 0; pass < 6; pass++) {
    const pos = geo.getAttribute('position');
    const out: number[] = [];
    let split = false;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, i + k);
      const e = [v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])];
      const m = Math.max(...e);
      if (m <= maxEdge) {
        for (const p of v) out.push(p.x, p.y, p.z);
        continue;
      }
      split = true;
      // Cut the longest edge in half.
      const j = e.indexOf(m);
      const A = v[j];
      const B = v[(j + 1) % 3];
      const C = v[(j + 2) % 3];
      const M = A.clone().add(B).multiplyScalar(0.5);
      out.push(A.x, A.y, A.z, M.x, M.y, M.z, C.x, C.y, C.z, M.x, M.y, M.z, B.x, B.y, B.z, C.x, C.y, C.z);
    }
    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    geo.dispose();
    geo = next;
    if (!split) break;
  }
  const merged = mergeVertices(geo, 1e-4);
  geo.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Inflated look from the renders: each face swells a little in its middle and stays put at its
 * seams, like a pumped-up vinyl panel. Uses the shape's own box to find the middle of each face.
 */
function puff(g: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const geo = subdivide(g, 0.55);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const c = bb.getCenter(new THREE.Vector3());
  const h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    const u = (p.x - c.x) / h.x;
    const v = (p.y - c.y) / h.y;
    const w = (p.z - c.z) / h.z;
    // The two directions along the face decide how far from its seams this spot is.
    const k = ax >= ay && ax >= az ? (1 - v * v) * (1 - w * w) : ay >= az ? (1 - u * u) * (1 - w * w) : (1 - u * u) * (1 - v * v);
    const d = amount * Math.max(0, k);
    pos.setXYZ(i, p.x + n.x * d, Math.max(0, p.y + n.y * d), p.z + n.z * d);
  }
  geo.computeVertexNormals();
  return geo;
}

function boxCorners(L: number, H: number, W: number, r: number, y0 = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const x of [-L / 2 + r, L / 2 - r]) for (const y of [y0 + r, y0 + H - r]) for (const z of [-W / 2 + r, W / 2 - r]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

/** Triangle shrunk toward its middle so a rounded edge of radius r ends on the original outline. */
function insetTriangle(t: BunkerType, r: number): Array<[number, number]> {
  const p = trianglePts(t);
  const v: Array<[number, number]> = [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]];
  const side = (i: number, j: number) => Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1]);
  const per = side(0, 1) + side(1, 2) + side(2, 0);
  const area = Math.abs((v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (v[1][1] - v[0][1])) / 2;
  const inr = (2 * area) / per;
  const cx = (v[0][0] + v[1][0] + v[2][0]) / 3;
  const cz = (v[0][1] + v[1][1] + v[2][1]) / 3;
  const k = Math.max(0.05, (inr - r) / inr);
  return v.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
}

function latheCylinder(r: number, h: number, roundTop = false): THREE.BufferGeometry {
  const e = Math.min(r * 0.25, h * 0.15, 0.6);
  // Can: soft, slightly domed top with a rounded rim (renders). Pin: a full round top.
  const dome = roundTop ? r * 0.32 : Math.min(r * 0.4, h * 0.12);
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8);
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, e + Math.sin(a) * e));
  }
  for (let i = 1; i <= 16; i++) {
    const a = (Math.PI / 2) * (i / 16);
    pts.push(new THREE.Vector2(Math.cos(a) * r, h - dome + Math.sin(a) * dome));
  }
  return new THREE.LatheGeometry(pts, 48);
}

function baseGeometry(t: BunkerType): THREE.BufferGeometry {
  const real = modelGeometry(t);
  if (real) return real;
  const L = t.length;
  const W = t.width;
  const H = t.height;
  switch (t.shape) {
    case 'cylinder':
      return latheCylinder(L / 2, H, !!t.plain);
    case 'beam': {
      // A long tube with flat ends and softly rounded rims (renders), not a capsule.
      const r = Math.min(H, W) / 2;
      const e = Math.min(r * 0.45, 0.55);
      const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
      for (let i = 0; i <= 8; i++) {
        const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8);
        pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, e + Math.sin(a) * e));
      }
      for (let i = 0; i <= 8; i++) {
        const a = (Math.PI / 2) * (i / 8);
        pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, L - e + Math.sin(a) * e));
      }
      pts.push(new THREE.Vector2(0, L));
      const g = new THREE.LatheGeometry(pts, 40);
      g.translate(0, -L / 2, 0);
      g.rotateZ(Math.PI / 2);
      g.translate(0, r, 0);
      return g;
    }
    case 'box': {
      const r = roundness(L, H, W);
      return puff(roundedHull(boxCorners(L, H, W, r), r), puffAmount(L, H, W));
    }
    case 'startbase':
    {
      const r = roundness(L, H, W) * 1.3;
      return puff(roundedHull(boxCorners(L, H, W, r), r), puffAmount(L, H, W));
    }
    case 'wall': {
      // Mini wall, from the newest renders: a long low block with a raised block across its middle.
      const base = H * 0.58;
      const r = roundness(L, base, W);
      const tabL = Math.min(L * 0.36, 3);
      const rb = roundness(tabL, H, W) * 0.8;
      const low = puff(roundedHull(boxCorners(L, base, W, r), r), puffAmount(L, base, W));
      const tab = puff(roundedHull(boxCorners(tabL, H, W, rb), rb), puffAmount(tabL, H, W));
      const g = mergeGeometries([low, tab])!;
      low.dispose();
      tab.dispose();
      return g;
    }
    case 'wing':
    case 'giantwedge': {
      const r = roundness(L, H, W);
      const sx = Math.max(0.05, (L / 2 - r) / (L / 2));
      const sy = Math.max(0.05, (H / 2 - r) / (H / 2));
      const corners: THREE.Vector3[] = [];
      for (const [x, h] of sideProfile(t)) {
        for (const z of [-W / 2 + r, W / 2 - r]) corners.push(new THREE.Vector3(x * sx, H / 2 + (h - H / 2) * sy, z));
      }
      return puff(roundedHull(corners, r), puffAmount(L, H, W));
    }
    case 'triprism': {
      const r = roundness(L, W, H);
      const tri = insetTriangle(t, r);
      const corners: THREE.Vector3[] = [];
      for (const [x, z] of tri) for (const y of [r, H - r]) corners.push(new THREE.Vector3(x, y, z));
      return puff(roundedHull(corners, r), puffAmount(L, W, H));
    }
    case 'triangle': {
      // Three-sided pyramid (renders): soft base corners, a fairly sharp peak, swollen faces.
      const r = Math.min(0.6, L * 0.08);
      const tip = 0.18;
      const corners = insetTriangle(t, r).map(([x, z]) => new THREE.Vector3(x, r, z));
      corners.push(new THREE.Vector3(0, H - tip, 0));
      return puff(roundedHull(corners, [r, r, r, tip]), puffAmount(L, H) * 0.8);
    }
    case 'pyramid':
      return templeLoft(L, W, H, t.topSize ?? L / 2);
    case 'plus': {
      // Clover (renders): a low X whose arms have rounded, pillowy tops and rounded ends.
      const r = Math.min(1.6, W * 0.36, H * 0.4);
      const a = puff(roundedHull(boxCorners(L, H, W, r), r), puffAmount(L, H, W));
      const b = puff(roundedHull(boxCorners(W, H, L, r), r), puffAmount(L, H, W));
      const g = mergeGeometries([a, b])!;
      a.dispose();
      b.dispose();
      // Arms lean in toward the top, so the arm ends and sides are slanted (renders).
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const k = 1 - 0.2 * Math.max(0, pos.getY(i)) / H;
        pos.setX(i, pos.getX(i) * k);
        pos.setZ(i, pos.getZ(i) * k);
      }
      g.computeVertexNormals();
      return g;
    }
  }
}

/**
 * Temple (renders): a square tower that narrows toward a small soft top, with sides that curve
 * in and flare out at the base like a tent skirt. Built as stacked rounded squares.
 */
function templeLoft(L: number, W: number, H: number, top: number): THREE.BufferGeometry {
  const rows = 28;
  const seg = 12; // points per rounded corner
  const pos: number[] = [];
  const ring = (hx: number, hz: number, rc: number, y: number) => {
    const out: Array<[number, number, number]> = [];
    const cs: Array<[number, number, number]> = [
      [hx - rc, hz - rc, 0],
      [-(hx - rc), hz - rc, Math.PI / 2],
      [-(hx - rc), -(hz - rc), Math.PI],
      [hx - rc, -(hz - rc), (3 * Math.PI) / 2],
    ];
    for (const [cx, cz, a0] of cs) {
      for (let i = 0; i < seg; i++) {
        const a = a0 + (Math.PI / 2) * (i / (seg - 1));
        out.push([cx + Math.cos(a) * rc, y, cz + Math.sin(a) * rc]);
      }
    }
    return out;
  };
  const rings: Array<Array<[number, number, number]>> = [];
  const capH = Math.min(0.6, H * 0.1);
  for (let r = 0; r <= rows; r++) {
    const f = r / rows;
    const y = f * (H - capH);
    // Concave sides: wide skirt at the ground, quickly narrowing, then nearly straight to the top.
    const k = 0.78 * f + 0.22 * (1 - Math.pow(1 - f, 2));
    const hx = L / 2 + (top / 2 - L / 2) * k;
    const hz = W / 2 + (top / 2 - W / 2) * k;
    const rc = Math.min(hx, hz) * (0.28 + 0.3 * f);
    rings.push(ring(hx, hz, rc, y));
  }
  // Soft top: a few rings closing in.
  const last = rings[rings.length - 1];
  for (let r = 1; r <= 5; r++) {
    const a = (Math.PI / 2) * (r / 5);
    const sc = Math.cos(a);
    const y = H - capH + Math.sin(a) * capH;
    rings.push(last.map(([x, , z]) => [x * sc, y, z * sc] as [number, number, number]));
  }
  const n = rings[0].length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = rings[r][i];
      const b = rings[r][j];
      const c = rings[r + 1][j];
      const d = rings[r + 1][i];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = mergeVertices(g, 1e-4);
  g.dispose();
  m.computeVertexNormals();
  return m;
}

function puffAmount(...dims: number[]): number {
  return Math.min(0.32, Math.min(...dims) * 0.065);
}

/** Builds a bunker standing on the ground, centered on (0, 0), in its own frame. */
export function bunkerGeometry(t: BunkerType, o: Orientation, over = false): THREE.BufferGeometry {
  const g = baseGeometry(t);
  if (o === 'lying') {
    if (t.shape === 'wing') g.rotateZ(Math.PI / 2);
    // The giant wedge lies on its long side with the slope on top, like the Wg on the World Cup chart.
    else if (t.shape === 'giantwedge') g.rotateZ(-Math.PI / 2);
    else if (standsOnSide(t)) {
      // The mini brick on its side: its length stands up, its height runs along the ground the same way
      // the old flat-lying brick did, and its width is the narrow side.
      g.rotateZ(Math.PI / 2);
      g.rotateY(Math.PI / 2);
    }
  }
  if (o === 'onEnd') g.rotateZ(Math.PI / 2);
  // Flipped over (giant wedge lying the other way up, Goldy): turned 180 degrees about the ground line.
  if (over) g.rotateX(Math.PI);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  // Triangles are already centered on their middle point, like the 2D outline; only lift them.
  // Real shapes from 3D files are already centered on the middle of their outline, like the 2D one.
  const keep = t.shape === 'triangle' || t.shape === 'triprism' || (!!t.model && o === 'upright');
  g.translate(keep ? 0 : -(bb.min.x + bb.max.x) / 2, -bb.min.y, keep ? 0 : -(bb.min.z + bb.max.z) / 2);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const NONE = 1e6;

/** How far the top moves between fully deflated and fully inflated (kept for the label maths). */
export function airTravel(t: BunkerType): number {
  return Math.min(1, Math.max(0.35, t.height / 5.5));
}

/** Long bunkers have end panels in the top color (giant brick, giant wedge, mini wall in the renders). */
function endPanel(t: BunkerType, o: Orientation): number {
  if (o === 'onEnd') return NONE;
  if (t.shape === 'wall' || (t.shape === 'box' && t.length >= 8)) return t.length / 2 - Math.min(1.4, t.length * 0.15);
  return NONE;
}

/** Whether a bunker has a top in the second color. Pins, Doritos and snake beams are one color. */
function hasCap(t: BunkerType): boolean {
  return !t.plain && t.shape !== 'triangle' && t.shape !== 'beam';
}

/**
 * Stores what the shader needs on every vertex: whether the top takes the second color, and
 * where the end panels start. The color edges then follow the bunker's own seams.
 */
function paint(geo: THREE.BufferGeometry, t: BunkerType, o: Orientation): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  const info = new Float32Array(n * 4);
  const side = new Float32Array(n);
  // A mini brick lying on its side keeps its blue top on one end (renders).
  const band = t.shape === 'wing' || t.shape === 'giantwedge' || t.shape === 'wall';
  const cap = !hasCap(t) ? 0 : band && o !== 'onEnd' ? 3 : standsOnSide(t) && o === 'lying' ? 2 : t.model ? 4 : 1;
  const end = endPanel(t, o);
  for (let i = 0; i < n; i++) info.set([cap, H, 0, end], i * 4);
  geo.setAttribute('aBunker', new THREE.BufferAttribute(info, 4));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  return geo;
}

/** The two bunker colors, shared by every bunker so a color change needs no rebuild. */
const bodyColor = { value: new THREE.Color(NXL_RED) };
const capColor = { value: new THREE.Color(NXL_BLUE) };

export function setBunkerColors(body: string, cap: string) {
  bodyColor.value.set(body);
  capColor.value.set(cap);
}

/** Colors each bunker: body color, with its top and end panels in the second color. */
export function patchBunkerMaterial(mat: THREE.Material, own?: { body: { value: THREE.Color }; cap: { value: THREE.Color } }): THREE.Material {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBody = own?.body ?? bodyColor;
    shader.uniforms.uCapColor = own?.cap ?? capColor;
    if (mat.userData.wear) shader.uniforms.tWear = mat.userData.wear;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${WORN_VERTEX_HEAD}
attribute vec4 aBunker;
varying vec3 vObjN;
varying float vObjX;
varying vec2 vCap;
varying float vObjH;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vObjN = normal;
vObjH = position.y / max(aBunker.y, 0.001);
vObjX = position.x;
vCap = vec2(aBunker.x, aBunker.w);
${WORN_VERTEX}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${WORN_FRAGMENT_HEAD}
uniform vec3 uBody;
uniform vec3 uCapColor;
varying vec3 vObjN;
varying float vObjX;
varying vec2 vCap;
varying float vObjH;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 n = normalize(vObjN);
  // A soft but clear seam where the top panel meets the sides.
  // 3 = band: everything but the two long profile sides (wedges, giant wedge, mini wall in the renders).
  // 4 = real shape from a 3D file: only the upward faces near the top, so seams lower down stay body colored.
  float top = vCap.x > 3.5 ? smoothstep(0.5, 0.6, n.y) * smoothstep(0.78, 0.84, vObjH)
    : vCap.x > 2.5 ? (1.0 - smoothstep(0.55, 0.65, abs(n.z))) * (1.0 - step(0.9, -n.y))
    : vCap.x > 1.5 ? smoothstep(0.5, 0.6, n.z) : vCap.x * smoothstep(0.5, 0.6, n.y);
  float end = step(vCap.y, abs(vObjX)) * smoothstep(0.55, 0.65, abs(n.x));
  diffuseColor.rgb = mix(uBody, uCapColor, max(top, end));
}
${WORN_FRAGMENT}`,
      );
  };
  mat.customProgramCacheKey = () => 'dodgy-bunker-v5';
  return mat;
}

function bunkerMaterial(b?: Pick<PlacedBunker, 'x' | 'twinId' | 'body' | 'cap'>): THREE.Material {
  // A bunker's own colors, or a mirrored twin's swapped ones (the shared colors the other way round, so a
  // color change still reaches it).
  const c = b ? colorsOf(b) : undefined;
  const own = !c ? undefined : c.swapped ? { body: capColor, cap: bodyColor } : b!.body || b!.cap ? { body: { value: new THREE.Color(c.body) }, cap: { value: new THREE.Color(c.cap) } } : undefined;
  // Glossy inflatable vinyl, like the renders: smooth, with bright soft highlights.
  return patchBunkerMaterial(
    new THREE.MeshPhysicalMaterial({ roughness: look.roughness, metalness: 0, clearcoat: look.clearcoat, clearcoatRoughness: 0.2, envMapIntensity: look.envMap }),
    own,
  );
}

export type GeoCache = Map<string, THREE.BufferGeometry>;

/** The painted shape for a bunker type, built once and shared by every copy. */
export function bunkerMesh(t: BunkerType, o: Orientation, cache?: GeoCache, over = false): THREE.BufferGeometry {
  const key = [t.id, o, t.length, t.width, t.height, t.topSize, t.model, over].join('|');
  let g = cache?.get(key);
  if (!g) {
    g = paint(bunkerGeometry(t, o, over), t, o);
    cache?.set(key, g);
  }
  return g;
}


/** Everything that changes how a placed bunker looks or sits; the field rebuilds only bunkers whose key changed. */
export const bunkerKey = (b: PlacedBunker) => `${b.x},${b.y},${b.rot},${shapeKey(b)}`;
/** The parts that change the mesh itself (not just where it sits). */
export const shapeKey = (b: PlacedBunker) => `${b.typeId},${b.orientation},${b.flip ? 1 : 0},${b.over ? 1 : 0},${b.name ?? ''},${b.name2 ?? ''},${b.air ?? ''},${b.body ?? ''},${b.cap ?? ''},${colorsOf(b).swapped ? 1 : 0}`;

export function placeBunker(b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip' | 'over' | 'twinId' | 'body' | 'cap'>, t: BunkerType, cache?: GeoCache): THREE.Mesh {
  const mat = bunkerMaterial(b);
  const mesh = new THREE.Mesh(bunkerMesh(t, b.orientation, cache, canFlipOver(t, b.orientation) && !!b.over), mat);
  const p = toWorld(b.x, b.y);
  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.y = (-b.rot * Math.PI) / 180;
  if (b.flip) mesh.scale.z = -1;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Makes flat turf read as grass, painted once into the texture (no cost while walking):
 * soft lighter and darker patches, then thousands of tiny blades in a few shades.
 */
function grassDetail(ctx: CanvasRenderingContext2D, W: number, H: number, pxPerFt: number) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Patches: wear and lush spots, a few feet across.
  const patches = Math.round((W * H) / (pxPerFt * pxPerFt * 40));
  for (let i = 0; i < patches; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (2 + rnd() * 5) * pxPerFt;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() < 0.5;
    g.addColorStop(0, light ? 'rgba(220,235,170,0.07)' : 'rgba(10,40,10,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Blades: short strokes leaning a little, batched by shade so it stays quick.
  const shades = ['rgba(255,255,220,0.10)', 'rgba(0,30,0,0.12)', 'rgba(180,220,120,0.08)'];
  const blades = Math.round((W * H) / 70);
  const len = Math.max(2, pxPerFt * 0.35);
  ctx.lineWidth = Math.max(1, pxPerFt * 0.06);
  ctx.lineCap = 'round';
  for (const shade of shades) {
    ctx.strokeStyle = shade;
    ctx.beginPath();
    for (let i = 0; i < blades / shades.length; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const a = -Math.PI / 2 + (rnd() - 0.5) * 1.2;
      const l = len * (0.5 + rnd());
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    ctx.stroke();
  }
}

/**
 * Painting the turf (grain and blades for millions of pixels) is slow, so each theme's turf is
 * painted once per visit and reused every time 3D opens. Only the current theme's is kept.
 */
const painted = new Map<string, HTMLCanvasElement>();
function paintOnce(key: string, paint: () => HTMLCanvasElement): HTMLCanvasElement {
  const k = look.id + ':' + key;
  let c = painted.get(k);
  if (!c) {
    for (const old of painted.keys()) if (!old.startsWith(look.id + ':')) painted.delete(old);
    painted.set(k, (c = paint()));
  }
  return c;
}

function grassTexture(stripes: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = paintOnce('grass' + stripes, () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = look.turf;
    ctx.fillRect(0, 0, size, size);
    if (stripes) {
      // Mowing stripes: one light and one dark band per texture tile.
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(0, 0, size / 2, size);
    }
    const img = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * look.grain;
      img.data[i] = Math.max(0, img.data[i] + n * 0.6);
      img.data[i + 1] = Math.max(0, img.data[i + 1] + n);
      img.data[i + 2] = Math.max(0, img.data[i + 2] + n * 0.4);
    }
    ctx.putImageData(img, 0, 0);
    grassDetail(ctx, size, size, 6);
    return c;
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** One big painted texture for the field: stripes, grass grain, grid lines and numbers. */
function fieldTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const PX = 16; // pixels per foot
  const W = (FIELD_LENGTH + FIELD_PAD * 2) * PX;
  const H = (FIELD_WIDTH + FIELD_PAD * 2) * PX;
  const c = paintOnce('field', () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = look.turf;
    ctx.fillRect(0, 0, W, H);
    const fx = (x: number) => (x + FIELD_PAD) * PX;
    const fy = (y: number) => (y + FIELD_PAD) * PX;
    // Mowing stripes every 10 ft.
    for (let x = -FIELD_PAD; x < FIELD_LENGTH + FIELD_PAD; x += 10) {
      if (Math.floor(x / 10) % 2 === 0) {
        ctx.fillStyle = `rgba(255,255,255,${look.stripe})`;
        ctx.fillRect(fx(x), 0, 10 * PX, H);
      }
    }
    // Grass grain.
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * look.grain;
      d[i] += n * 0.5;
      d[i + 1] += n;
      d[i + 2] += n * 0.35;
    }
    ctx.putImageData(img, 0, 0);
    grassDetail(ctx, W, H, PX);
    // Grid: thin, soft painted lines that sit in the grass. Boundary and both center lines a little stronger.
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = look.lineColor;
    ctx.lineWidth = 0.12 * PX;
    ctx.beginPath();
    for (let x = 10; x < FIELD_LENGTH; x += 10) {
      ctx.moveTo(fx(x), fy(0));
      ctx.lineTo(fx(x), fy(FIELD_WIDTH));
    }
    for (let y = 10; y < FIELD_WIDTH; y += 10) {
      ctx.moveTo(fx(0), fy(y));
      ctx.lineTo(fx(FIELD_LENGTH), fy(y));
    }
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#f2f2ec';
    ctx.lineWidth = 0.26 * PX;
    ctx.strokeRect(fx(0), fy(0), FIELD_LENGTH * PX, FIELD_WIDTH * PX);
    // Both center lines dotted (Goldy, Dec 20).
    ctx.setLineDash([0.01, 1.1 * PX]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.4 * PX;
    ctx.beginPath();
    ctx.moveTo(fx(FIELD_LENGTH / 2), fy(0));
    ctx.lineTo(fx(FIELD_LENGTH / 2), fy(FIELD_WIDTH));
    // The long center line at 60 ft, as thick as the 50 (Goldy, Dec 20).
    ctx.moveTo(fx(0), fy(FIELD_WIDTH / 2));
    ctx.lineTo(fx(FIELD_LENGTH), fy(FIELD_WIDTH / 2));
    ctx.stroke();
    ctx.restore();
    // Numbers along both sidelines, readable from that sideline.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = (text: string, x: number, y: number, flip: boolean, size: number) => {
      ctx.save();
      ctx.translate(fx(x), fy(y));
      if (flip) ctx.rotate(Math.PI);
      ctx.font = look.numberFont.replace('{s}', String(size * PX)).replace('{f}', uiFont());
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    for (let x = 10; x < FIELD_LENGTH; x += 10) {
      label(String(x), x, FIELD_WIDTH - 5, false, 3.2);
      label(String(FIELD_LENGTH - x), x, 5, true, 3.2);
    }
    label('75', FIELD_LENGTH / 2, FIELD_WIDTH - 5, false, 4.2);
    label('75', FIELD_LENGTH / 2, 5, true, 4.2);
    return c;
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function netTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = 'rgba(20,20,20,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ---- Painted-on name labels, where a logo would normally go ----

const labelGeo = new THREE.PlaneGeometry(1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const ray = new THREE.Raycaster();

function labelMaterial(text: string, mats: Map<string, THREE.MeshBasicMaterial>): THREE.MeshBasicMaterial {
  let mat = mats.get(text);
  if (mat) return mat;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `800 64px ${uiFont()}`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 24;
  c.width = Math.min(1024, w);
  c.height = 84;
  ctx.font = font;
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, 44, c.width - 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  mat.userData.aspect = c.width / c.height;
  mats.set(text, mat);
  return mat;
}

/** How a point on the surface moves at full air: blended from the three corners of its triangle. */
function airMoveAt(geo: THREE.BufferGeometry, face: THREE.Face, point: THREE.Vector3, H: number, T: number): THREE.Vector3 {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const side = geo.getAttribute('aSide');
  const ids = [face.a, face.b, face.c];
  const pts = ids.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i));
  const bary = new THREE.Vector3();
  THREE.Triangle.getBarycoord(point, pts[0], pts[1], pts[2], bary);
  const w = [bary.x, bary.y, bary.z];
  const out = new THREE.Vector3();
  ids.forEach((i, k) => {
    const f = Math.min(1, Math.max(0, pts[k].y / H));
    const nx = nor.getX(i);
    const nz = nor.getZ(i);
    const s = (side ? side.getX(i) : 0) * Math.sin(Math.PI * f);
    out.x += w[k] * nx * s;
    out.z += w[k] * nz * s;
    out.y += w[k] * 0.5 * T * f * f;
  });
  return out;
}

/** Finds two spots on the bunker's sides (found by aiming at it) and lays its Bunker names layer name flat on them. */
function addSideLabels(mesh: THREE.Mesh, t: BunkerType, b: PlacedBunker, mats: Map<string, THREE.MeshBasicMaterial>, side?: NameSide, logo = false) {
  for (const c of [...mesh.children]) if (c.userData.nameLabel) mesh.remove(c);
  if (t.shape === 'startbase') return;
  // Only the names from the Bunker names layer go on the bunkers (Goldy); a bunker with no name gets no text.
  // Each face shows the name of the end it looks toward (Goldy's Name-A2), or the one end picked in Show.
  if (!nameFor(b, 1) && !nameFor(b, 2)) return;
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  const size = bb.getSize(new THREE.Vector3());
  const probe = new THREE.Mesh(geo);
  const turn = (-b.rot * Math.PI) / 180;
  const y = H * (t.shape === 'triangle' || t.shape === 'pyramid' ? 0.33 : t.shape === 'wall' ? 0.45 : 0.5);
  const dirs: THREE.Vector3[] = t.shape === 'triangle' ? [new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(Math.cos(Math.PI / 3), 0, Math.sin(Math.PI / 3))]
    : t.shape === 'beam' || size.x > size.z * 1.2 ? [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]
    : [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];
  for (const d of dirs) {
    // Under the logo, on a side that wears one.
    const under = logo && logoSides(t.id, b.orientation).some(([x, z]) => -(d.x * x + d.z * z) > 0.7);
    const from = d.clone().multiplyScalar(-50).add(new THREE.Vector3(0, under ? Math.min(y, Math.max(0.42, H * logoMiddle(t.id) - 1.5)) : y, 0));
    ray.set(from, d);
    const hit = ray.intersectObject(probe, false)[0];
    if (!hit || !hit.face) continue;
    // Which end this face looks toward, in the field (the mesh is turned, and mirrored twins are flipped).
    const out = hit.face.normal.clone();
    if (b.flip) out.z *= -1;
    out.applyAxisAngle(UP, turn);
    const text = nameFor(b, side === 1 || side === 2 ? side : sideFacing(out.x)).toUpperCase();
    if (!text) continue;
    const mat = labelMaterial(text, mats);
    // Label width fits the face it sits on.
    const across = Math.abs(d.x) > 0.5 ? size.z : size.x;
    const height = Math.min(0.9, H * 0.18, (across * 0.75) / mat.userData.aspect);
    const width = height * mat.userData.aspect;
    const label = new THREE.Mesh(labelGeo, mat);
    label.scale.set(width, height, 1);
    const n = hit.face.normal.clone().normalize();
    label.position.copy(hit.point).addScaledVector(n, 0.06);
    label.lookAt(label.position.clone().add(n));
    if (b.flip) label.scale.x *= -1;
    label.renderOrder = 2;
    // Remember how this spot moves with the air (same math as the shader), so the label rides on the bulge.
    label.userData.base = label.position.clone();
    label.userData.nameLabel = true;
    label.userData.move = airMoveAt(geo, hit.face, hit.point, H, airTravel(t));

    mesh.add(label);
  }
}


export interface FieldScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setShadows: (on: boolean, renderer: THREE.WebGLRenderer) => void;
  /** Moves the sun (sky, light and shadows). refreshLight also re-lights the bunkers from the new sky (slower). */
  setSun: (spot: SunSpot, refreshLight?: boolean) => void;
  /** Lights the bunkers from the sky again. Needed when a device gives back the 3D it took away: three.js fills in everything else. */
  relight: () => void;
  setAir: (all: number) => void;
  /** Redraws the zones and the shown field walk layers on the field. */
  setOverlays: (zones: Zone[], marks: Mark[], shown: Partial<Record<MarkLayer, boolean>>, showZones?: boolean, lane?: LaneLook, nameSide?: NameSide, picked?: string | null) => void;
  /** Grab handles on the shown marks' points. */
  handles: () => THREE.Object3D[];
  /** Shows or hides the names printed on the bunkers. */
  setNames: (on: boolean, side?: NameSide) => void;
  /** Things you can aim at when marking in 3D: the bunkers. Each carries userData.bunkerId. */
  pickables: THREE.Object3D[];
  /** The field: brings the bunkers in line with the layout. Removed bunkers are heaved over the net. */
  /** Which bunkers wear a logo (their names move out of its way). */
  setWorn: (ids: Set<string>) => void;
  /** The worn kit on every bunker, or the normal one. `onReady` hears when its picture is in. */
  setKit: (worn: boolean, onReady: () => void) => void;
  syncBunkers: (bunkers: PlacedBunker[]) => void;
  /** Runs the flying bunkers; true while any are still in the air. */
  tick: (dt: number) => boolean;
  dispose: () => void;
}

// ---- Zones and field walk layers in 3D ----

/** Smooth closed outline through the zone points, like the soft 2D zones. */
function smoothLoop(points: number[]): THREE.Vector2[] {
  const v: THREE.Vector3[] = [];
  for (let i = 0; i < points.length; i += 2) v.push(new THREE.Vector3(points[i] - FIELD_LENGTH / 2, 0, points[i + 1] - FIELD_WIDTH / 2));
  if (v.length < 3) return [];
  const curve = new THREE.CatmullRomCurve3(v, true, 'centripetal');
  return curve.getPoints(Math.max(40, v.length * 6)).map((p) => new THREE.Vector2(p.x, -p.z));
}

function textPlane(text: string, color: string, heightFt: number): THREE.Mesh {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `800 72px ${uiFont()}`;
  ctx.font = font;
  c.width = Math.min(2048, Math.ceil(ctx.measureText(text).width) + 40);
  c.height = 100;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#00000088';
  ctx.strokeText(text, c.width / 2, 52);
  ctx.fillStyle = color;
  ctx.fillText(text, c.width / 2, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry((heightFt * c.width) / c.height, heightFt), mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

function markObject(m: Mark, lane: LaneLook, picked = false): THREE.Group {
  const g = new THREE.Group();
  const color = new THREE.Color(layerInfo(m.layer).color);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
  const hs = markHeights(m, lane.gun);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < m.points.length; i += 2) pts.push(new THREE.Vector3(m.points[i] - FIELD_LENGTH / 2, hs[i / 2], m.points[i + 1] - FIELD_WIDTH / 2));
  if (pts.length < 2) return g;
  let path: THREE.Curve<THREE.Vector3>;
  // Lanes are drawn wider so they read from across the field (Goldy).
  let radius = m.layer === 'breakout' ? 0.35 : m.layer === 'lane' ? 0.32 : 0.22;
  const flight = m.layer === 'lane' && pts.length === 2 ? laneFlight(Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z), pts[0].y, pts[1].y, lane.paint) : null;
  if (flight) {
    // The real ball (the Shot card's paint), aimed the lowest way that reaches the end (deck physics, src/physics/lanes.ts).
    const a = pts[0], b = pts[1];
    const at = (f: number, y: number) => new THREE.Vector3(a.x + (b.x - a.x) * f, y, a.z + (b.z - a.z) * f);
    const arc = flight.path.map((p) => at(p.f, p.y));
    path = new THREE.CatmullRomCurve3(arc, false, 'centripetal');
    const slow = slowAt(flight, lane.bounce);
    if (lane.cones) {
      radius = 0.11;
      laneCone(g, a, b, flight, at);
    }
    // Past the point where it slows under 100 fps, the line goes faint: it might bounce there.
    const mainMat = lane.cones ? new THREE.MeshBasicMaterial({ color: CONE_MID, transparent: true, opacity: 0.95, depthWrite: false }) : mat;
    const fastArc = slow === null ? arc : arc.filter((_, i) => flight.path[i].f <= slow).concat(at(slow, yAt(flight, slow)));
    if (fastArc.length >= 2) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fastArc, false, 'centripetal'), 64, radius, 8, false), mainMat));
    if (slow !== null) {
      // Under 100 fps the lane goes dotted: it might bounce there (Goldy).
      const dots = new THREE.CatmullRomCurve3([at(slow, yAt(flight, slow)), ...arc.filter((_, i) => flight.path[i].f > slow)], false, 'centripetal');
      const count = Math.max(3, Math.round(dots.getLength() / 1.6));
      const dotGeo = new THREE.SphereGeometry(radius * 1.3, 8, 6);
      const ball = new THREE.InstancedMesh(dotGeo, mainMat, count);
      const mtx = new THREE.Matrix4();
      for (let k = 0; k < count; k++) ball.setMatrixAt(k, mtx.makeTranslation(dots.getPoint(k / (count - 1))));
      g.add(ball);
      const note = textPlane(slowText(flight.fps), SLOW_NOTE, 1.3);
      note.position.set(b.x, 0.09, b.z + 2.4);
      g.add(note);
    }
    // Match weather on: where the paint really goes in that wind (blue), from the same aim.
    const windy = lane.wind ? windLane(Math.hypot(b.x - a.x, b.z - a.z), a.y, b.y, laneAz(a.x, a.z, b.x, b.z), lane.wind, lane.paint) : null;
    if (windy) {
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const rx = -(b.z - a.z) / len, rz = (b.x - a.x) / len;
      const blown = windy.map((q) => at(q.f, q.y).add(new THREE.Vector3(rx * q.side, 0, rz * q.side)));
      const windMat = new THREE.MeshBasicMaterial({ color: WIND_COLOR, transparent: true, opacity: 0.95, depthWrite: false });
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(blown, false, 'centripetal'), 64, 0.16, 8, false), windMat));
      const end = blown[blown.length - 1];
      const spot = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.0, 24), new THREE.MeshBasicMaterial({ color: WIND_COLOR, side: THREE.DoubleSide, depthWrite: false }));
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(end.x, 0.09, end.z);
      g.add(spot);
      const note = textPlane(windNote(windy[windy.length - 1].side), WIND_COLOR, 1.3);
      note.position.set(end.x, 0.09, end.z - 2.4);
      g.add(note);
    }
  } else if (m.layer === 'lane' && pts.length === 2) {
    // Out of reach for this paint: a straight dashed line only.
    path = polyCurve(pts);
  } else path = m.layer === 'breakout' && pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : polyCurve(pts);
  if (m.layer !== 'lane') g.add(new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(32, pts.length * 24), radius, 8, false), mat));
  else if (!flight) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color, dashSize: 1.5, gapSize: 1 })).computeLineDistances());
  // A light oval inside the line for each ball in the air. They're drawn after the see-through line, so they show in it.
  const balls = m.layer === 'breakout' || lane.cones || (m.layer === 'lane' && !flight) ? [] : ballsOn((flight ? flight.path.map((p) => [pts[0].x + (pts[1].x - pts[0].x) * p.f, p.y, pts[0].z + (pts[1].z - pts[0].z) * p.f]) : pts.map((p) => [p.x, p.y, p.z])), lane.paint, 0, flight ? slowAt(flight, lane.bounce) ?? 1 : 1);
  if (balls.length) {
    const ovals = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: ballColor(layerInfo(m.layer).color), transparent: true, depthWrite: false }), balls.length);
    const up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(radius * 0.64, OVAL_HALF, radius * 0.64);
    balls.forEach(({ at, dir }, i) => ovals.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(at[0], at[1], at[2]), new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(dir[0], dir[1], dir[2])), size)));
    ovals.renderOrder = 1;
    g.add(ovals);
  }
  if (m.layer === 'lane') {
    // Faint track on the ground under the arc, so you can see where it travels.
    const ground = pts.map((p) => new THREE.Vector3(p.x, 0.07, p.z));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ground), new THREE.LineDashedMaterial({ color, dashSize: 1, gapSize: 1, transparent: true, opacity: 0.6 })).computeLineDistances());
    // Landing spot ring.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pts[1].x, 0.08, pts[1].z);
    g.add(ring);
  }
  // Picked (Goldy, Dec 20: keep a new line highlighted until Set): a blue glow along it and white dots on its points.
  if (picked) {
    const glow = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.25, depthWrite: false });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(16, pts.length * 12), radius * 2 + 0.35, 8, false), glow));
    const dotMat = new THREE.MeshBasicMaterial({ color: m.locked ? 0xb0b0b0 : 0xffffff });
    for (const p of pts) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), dotMat);
      d.position.copy(p);
      g.add(d);
    }
  }
  // Grab handles: hold a point and drag it to move it.
  pts.forEach((p, i) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    h.position.copy(p);
    h.userData.handle = { markId: m.id, index: i };
    g.add(h);
  });
  // Arrow head at the end and a dot at the start.
  const end = path.getPoint(1);
  const dir = path.getTangent(1).normalize();
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 3.2, radius * 9, 12), mat);
  head.position.copy(end);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(head);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.6, 16, 12), mat);
  dot.position.copy(pts[0]);
  g.add(dot);
  if (m.layer === 'bounce' && pts.length > 2) {
    // Bounce spot: a white dot with a ring, right where the ball hits.
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    b.position.copy(pts[1]);
    g.add(b);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.1, 8, 24), new THREE.MeshBasicMaterial({ color }));
    ring.position.copy(pts[1]);
    ring.lookAt(pts[0]);
    g.add(ring);
  }
  if (m.name) {
    const label = textPlane(m.name, layerInfo(m.layer).color, 1.6);
    label.position.set(pts[0].x, 0.08, pts[0].z - 2.2);
    g.add(label);
  }
  return g;
}

/** Height of the calm-air arc at f (0-1 along the lane). */
function yAt(flight: LaneFlight, f: number): number {
  const p = flight.path;
  for (let i = 1; i < p.length; i++) if (p[i].f >= f) return p[i - 1].y + ((p[i].y - p[i - 1].y) * (f - p[i - 1].f)) / (p[i].f - p[i - 1].f || 1);
  return p[p.length - 1].y;
}

/**
 * The 3D shot cone (Goldy: "red/white/red lines"): the white calm-air line is drawn by the caller; here go the
 * two red edge lines where a 0 to 2 mph breeze from any side can push the ball, and a faint skin between them
 * that is also as tall as the breeze can lift or drop it. Read from the table worked out beforehand.
 */
function laneCone(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, flight: LaneFlight, at: (f: number, y: number) => THREE.Vector3) {
  const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
  const sp = flight.spread;
  const n = sp.side.length - 1;
  const spreadAt = (f: number, arr: number[]) => {
    const q = Math.min(n, f * n), i = Math.floor(q), j = Math.min(n, i + 1);
    return arr[i] + (arr[j] - arr[i]) * (q - i);
  };
  const steps = 40, around = 16;
  const left: THREE.Vector3[] = [], right: THREE.Vector3[] = [];
  const pos: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const f = k / steps;
    const c = at(f, yAt(flight, f));
    const s = spreadAt(f, sp.side), up = spreadAt(f, sp.up), down = spreadAt(f, sp.down);
    left.push(c.clone().addScaledVector(side, -s));
    right.push(c.clone().addScaledVector(side, s));
    for (let r = 0; r <= around; r++) {
      const t = (r / around) * Math.PI * 2;
      const lift = Math.sin(t) >= 0 ? up : down;
      const p = c.clone().addScaledVector(side, Math.cos(t) * s);
      p.y += Math.sin(t) * Math.max(lift, 0.02);
      pos.push(p.x, p.y, p.z);
    }
  }
  const idx: number[] = [];
  for (let k = 0; k < steps; k++)
    for (let r = 0; r < around; r++) {
      const i = k * (around + 1) + r, j = i + around + 1;
      idx.push(i, j, i + 1, i + 1, j, j + 1);
    }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setIndex(idx);
  g.add(new THREE.Mesh(skin, new THREE.MeshBasicMaterial({ color: CONE_EDGE, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })));
  const edge = new THREE.MeshBasicMaterial({ color: CONE_EDGE, transparent: true, opacity: 0.95, depthWrite: false });
  for (const line of [left, right]) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 40, 0.07, 6, false), edge));
}

/** The break/bounce heat map, laid on the field. */
function heatObject(marks: Mark[], bounce: number, paint: number): THREE.Mesh | null {
  const c = heatMap(shooters(marks), bounce, paint);
  if (!c) return null;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_LENGTH, FIELD_WIDTH).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.position.y = 0.04;
  m.renderOrder = 1;
  return m;
}

/** Straight pieces between points. */
function polyCurve(pts: THREE.Vector3[]): THREE.Curve<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i + 1 < pts.length; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  return path;
}

function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | undefined;
    if (mat) {
      const map = (mat as THREE.MeshBasicMaterial).map;
      map?.dispose();
      mat.dispose();
    }
  });
}

function buildOverlays(zones: Zone[], marks: Mark[], shown: Partial<Record<MarkLayer, boolean>>, showZones: boolean, lane: LaneLook, nameSide?: NameSide, picked?: string | null): THREE.Group {
  const g = new THREE.Group();
  if (lane.heat && shown.lane) {
    const heat = heatObject(marks.filter((m) => m.id !== 'draft'), lane.bounce, lane.paint);
    if (heat) g.add(heat);
  }
  for (const z of showZones ? zones : []) {
    const loop = smoothLoop(z.points);
    if (loop.length < 3) continue;
    const shape = new THREE.Shape(loop);
    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(z.color), transparent: true, opacity: 0.2, depthWrite: false }));
    fill.position.y = 0.05;
    fill.renderOrder = 1;
    g.add(fill);
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(loop.map((p) => new THREE.Vector3(p.x, 0.06, -p.y))), new THREE.LineBasicMaterial({ color: new THREE.Color(z.color), transparent: true, opacity: 0.55 }));
    g.add(edge);
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < z.points.length; i += 2) {
      cx += z.points[i];
      cy += z.points[i + 1];
    }
    const n = z.points.length / 2;
    const text = labelText(z, nameSide).replace('\n', ' / ');
    if (!text) continue;
    const label = textPlane(text, '#ffffff', 2.4);
    const at = z.nameAt;
    label.position.set(cx / n + (at?.dx ?? 0) - FIELD_LENGTH / 2, 0.08, cy / n + (at?.dy ?? 0) - FIELD_WIDTH / 2);
    label.rotation.z = (-(at?.rot ?? 0) * Math.PI) / 180;
    label.renderOrder = 2;
    g.add(label);
  }
  for (const m of marks) if (shown[m.layer]) g.add(markObject(m, lane, m.id === picked));
  return g;
}

/** Dark curtain walls around the field, like the renders. */
function addBackdrop(scene: THREE.Scene, track: <T extends { dispose: () => void }>(x: T) => T) {
  const h = 26;
  const gap = 30;
  const W = FIELD_LENGTH + gap * 2;
  const D = FIELD_WIDTH + gap * 2;
  const mat = track(new THREE.MeshStandardMaterial({ color: look.walls, roughness: 0.95, side: THREE.DoubleSide }));
  const boardMat = track(new THREE.MeshStandardMaterial({ color: look.boards, roughness: 0.8 }));
  const sides: Array<[number, number, number, number]> = [
    [0, -D / 2, W, 0],
    [0, D / 2, W, 0],
    [-W / 2, 0, D, Math.PI / 2],
    [W / 2, 0, D, Math.PI / 2],
  ];
  for (const [x, z, len, ry] of look.scenery !== 'none' ? [] : sides) {
    const wall = new THREE.Mesh(track(new THREE.PlaneGeometry(len, h)), mat);
    wall.position.set(x, h / 2, z);
    wall.rotation.y = ry;
    scene.add(wall);
  }
  // Low dark boards along the field edge. The banners hang on them (src/lib/banners.ts).
  const bW = FIELD_LENGTH + 14;
  const bD = FIELD_WIDTH + 14;
  for (const [x, z, len, ry] of [
    [0, -bD / 2, bW, 0],
    [0, bD / 2, bW, 0],
    [-bW / 2, 0, bD, Math.PI / 2],
    [bW / 2, 0, bD, Math.PI / 2],
  ] as Array<[number, number, number, number]>) {
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(len, 3, 0.3)), boardMat);
    board.position.set(x, 1.5, z);
    board.rotation.y = ry;
    board.receiveShadow = true;
    scene.add(board);
  }
}

/** Scenery outside the netting, by theme: meadow, forest or desert. Never on the field. */
function addScenery(scene: THREE.Scene, track: <T extends { dispose: () => void }>(x: T) => T) {
  const kind = look.scenery;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = (color: number, rough = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  const outside = (x: number, z: number, m: number) => Math.abs(x) > FIELD_LENGTH / 2 + m || Math.abs(z) > FIELD_WIDTH / 2 + m;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, shadow = true) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadow;
    statics.push(mesh);
    return mesh;
  };
  // Hills, trees and rocks never move, so they're joined into a few big shapes at the end
  // (one per color) instead of hundreds of separate ones. Looks the same, far less work per frame.
  const statics: THREE.Mesh[] = [];

  // Rolling hills on the horizon.
  const hillColor = { meadow: 0x9cc27a, forest: 0x5e7f45, desert: 0xc98b5e, none: 0x9cc27a }[kind];
  const hillGeo = track(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2));
  const hillMat = mat(hillColor, 1);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.3;
    const d = 320 + rnd() * 160;
    const h = add(hillGeo, hillMat, Math.cos(a) * d, -2, Math.sin(a) * d, 110 + rnd() * 90, 22 + rnd() * 30, 90 + rnd() * 70, false);
    h.rotation.y = rnd() * Math.PI;
  }

  // Trees.
  const trunkGeo = track(new THREE.CylinderGeometry(0.6, 0.9, 7, 8));
  const blobGeo = track(new THREE.IcosahedronGeometry(1, 2));
  const coneGeo = track(new THREE.ConeGeometry(1, 1, 10));
  const trunkMat = mat(0x8a6446, 0.9);
  const leafColors =
    kind === 'forest' ? [0x2f6b3f, 0x3c7d4a, 0x2a5e3a, 0x4a8a50] : kind === 'desert' ? [0x5f8f4e, 0x6f9a58, 0x557f47] : [0x7fb35e, 0x94c46a, 0x6aa457, 0xa9cf7a];
  const leafMats = leafColors.map((c) => mat(c, 0.85));
  const pick = () => leafMats[Math.floor(rnd() * leafMats.length)];

  const roundTree = (x: number, z: number, s: number) => {
    add(trunkGeo, trunkMat, x, 3.5 * s, z, s, s, s);
    const n = 2 + Math.floor(rnd() * 3);
    for (let b = 0; b < n; b++) {
      const r = (4 + rnd() * 2.5) * s;
      add(blobGeo, pick(), x + (rnd() - 0.5) * 4 * s, (8 + b * 2.5 + rnd() * 2) * s, z + (rnd() - 0.5) * 4 * s, r, r * (0.85 + rnd() * 0.3), r);
    }
  };
  const pineTree = (x: number, z: number, s: number) => {
    add(trunkGeo, trunkMat, x, 3.5 * s, z, s * 0.8, s, s * 0.8);
    const m = pick();
    for (let k = 0; k < 3; k++) add(coneGeo, m, x, (8 + k * 5) * s, z, (7 - k * 1.8) * s, 9 * s, (7 - k * 1.8) * s);
  };
  // Saguaro cactus: a tall ribbed trunk with one or two arms bending up.
  const capsule = track(new THREE.CapsuleGeometry(1, 1, 4, 10));
  const cactus = (x: number, z: number, s: number) => {
    const m = pick();
    const tall = (9 + rnd() * 6) * s;
    add(capsule, m, x, tall / 2, z, 1.1 * s, tall / 3, 1.1 * s);
    const arms = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < arms; k++) {
      const side = k === 0 ? 1 : -1;
      const a = rnd() * Math.PI;
      const dx = Math.cos(a) * side;
      const dz = Math.sin(a) * side;
      const y0 = tall * (0.35 + rnd() * 0.2);
      add(capsule, m, x + dx * 1.8 * s, y0, z + dz * 1.8 * s, 0.75 * s, 1.1 * s, 0.75 * s).quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz));
      add(capsule, m, x + dx * 3.2 * s, y0 + 3 * s, z + dz * 3.2 * s, 0.75 * s, 1.8 * s, 0.75 * s);
    }
  };

  const count = kind === 'forest' ? 130 : kind === 'desert' ? 46 : 60;
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const d = (kind === 'forest' ? 120 : 140) + rnd() * 170;
    const x = Math.cos(a) * d * 1.15;
    const z = Math.sin(a) * d;
    if (!outside(x, z, 30)) continue;
    const s = 0.8 + rnd() * 0.9;
    if (kind === 'forest') (rnd() < 0.8 ? pineTree : roundTree)(x, z, s * 1.2);
    else if (kind === 'desert') cactus(x, z, s);
    else roundTree(x, z, s);
  }

  // Red rock mesas on the horizon: flat tops with layered bands.
  if (kind === 'desert') {
    const mesaGeo = track(new THREE.CylinderGeometry(0.8, 1, 1, 7));
    const bands = [0xb4573a, 0xc9714a, 0xa94c33].map((c) => mat(c, 0.95));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      const d = 380 + rnd() * 160;
      const w = 50 + rnd() * 60;
      const h = 40 + rnd() * 50;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const rot = rnd() * Math.PI;
      for (let b = 0; b < 3; b++) {
        const k = 1 - b * 0.12;
        add(mesaGeo, bands[b], x, (h / 3) * (b + 0.5), z, w * k, h / 3, w * 0.6 * k, false).rotation.y = rot;
      }
    }
  }

  // Little flowers (or pebbles) on the ground outside the field.
  const dotGeo = track(new THREE.SphereGeometry(0.35, 8, 6));
  const dotColors =
    kind === 'forest' ? [0xf3e9d2, 0xd9a441, 0xb5543c] : kind === 'desert' ? [0xb06a45, 0xd9b48a, 0x8fa07a, 0xf2c94c] : [0xfff4f0, 0xffc7d9, 0xffe08a, 0xd9c7ff, 0xffffff];
  const m4 = new THREE.Matrix4();
  for (const c of dotColors) {
    const n = 200;
    const inst = new THREE.InstancedMesh(dotGeo, mat(c, 0.7), n);
    let k = 0;
    while (k < n) {
      const x = (rnd() - 0.5) * 420;
      const z = (rnd() - 0.5) * 300;
      if (!outside(x, z, 12)) continue;
      m4.makeTranslation(x, 0.25, z);
      inst.setMatrixAt(k++, m4);
    }
    scene.add(inst);
  }

  const groups = new Map<string, { mat: THREE.Material; shadow: boolean; geos: THREE.BufferGeometry[] }>();
  for (const m of statics) {
    m.updateMatrix();
    const mat = m.material as THREE.Material;
    const key = mat.uuid + (m.castShadow ? ':s' : '');
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { mat, shadow: m.castShadow, geos: [] }));
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    g.geos.push(geo);
  }
  for (const g of groups.values()) {
    const merged = mergeGeometries(g.geos, false);
    g.geos.forEach((x) => x.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(track(merged), g.mat);
    mesh.castShadow = g.shadow;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
}

/** Which way the sun is, from the middle of the field. az: around (degrees), el: up from the horizon (degrees). */
export function sunDirection(spot: SunSpot): THREE.Vector3 {
  const el = THREE.MathUtils.clamp(spot.el, 2, 90);
  return new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(spot.az));
}

export function buildFieldScene(layout: Layout, library: BunkerType[], renderer: THREE.WebGLRenderer, sunSpot?: SunSpot): FieldScene {
  setBunkerColors(palette.body, palette.cap);
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // Afternoon sun: about 35 degrees up, coming from the south-west.
  // A sun placed by hand wins over the theme's sun.
  const sunDir = sunDirection(sunSpot ?? { az: look.sunAzimuth, el: look.sunElevation });

  const sky = new Sky();
  sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  // Clear afternoon sky, like the renders.
  u['turbidity'].value = look.turbidity;
  u['rayleigh'].value = look.rayleigh;
  u['mieCoefficient'].value = look.mie;
  u['mieDirectionalG'].value = 0.8;
  u['sunPosition'].value.copy(sunDir);
  scene.add(sky);

  // Light the bunkers with the sky too, so colors look natural.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  const sky2 = new Sky();
  sky2.scale.setScalar(4000);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = u[k].value;
  sky2.material.uniforms['sunPosition'].value.copy(sunDir);
  skyScene.add(sky2);
  let env = pmrem.fromScene(skyScene);
  scene.environment = env.texture;
  scene.environmentIntensity = look.envIntensity;

  const sun = new THREE.DirectionalLight(look.sunColor, look.sunIntensity);
  sun.position.copy(sunDir).multiplyScalar(200);
  sun.target.position.set(0, 0, 0);
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -110;
  sc.right = 110;
  sc.top = 110;
  sc.bottom = -110;
  sc.near = 10;
  sc.far = 500;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(look.hemiSky, look.hemiGround, look.hemiIntensity));

  scene.fog = new THREE.Fog(look.fog, look.fogNear, look.fogFar);

  // Ground: mown turf on the field, plainer grass around it.
  const outerTex = track(grassTexture(false));
  outerTex.repeat.set(60, 60);
  const outer = new THREE.Mesh(track(outerGround()), track(new THREE.MeshStandardMaterial({ map: outerTex, roughness: 1, color: look.outerTurf })));
  outer.rotation.x = -Math.PI / 2;
  outer.receiveShadow = true;
  scene.add(outer);

  // The field: mown turf with the 10 ft grid and numbers painted on, like the layout renders.
  const fieldTex = track(fieldTexture(renderer));
  const field = new THREE.Mesh(track(new THREE.PlaneGeometry(FIELD_LENGTH + FIELD_PAD * 2, FIELD_WIDTH + FIELD_PAD * 2)), track(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.95 })));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  // Safety netting around the field on poles (placement is a guess: 10 ft outside the lines).
  const netTex = track(netTexture());
  const netH = 18;
  const gap = 10;
  const netMat = track(new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: look.netColor }));
  const poleMat = track(new THREE.MeshStandardMaterial({ color: look.poleColor, roughness: 0.6, metalness: look.scenery !== 'none' ? 0 : 0.4 }));
  const poleGeo = track(new THREE.CylinderGeometry(0.2, 0.2, netH, 8));
  const W = FIELD_LENGTH + gap * 2;
  const D = FIELD_WIDTH + gap * 2;
  const sides: Array<[number, number, number, number]> = [
    [0, -D / 2, W, 0],
    [0, D / 2, W, 0],
    [-W / 2, 0, D, Math.PI / 2],
    [W / 2, 0, D, Math.PI / 2],
  ];
  for (const [x, z, len, ry] of sides) {
    const t = netTex.clone();
    t.needsUpdate = true;
    t.repeat.set(len / 1.5, netH / 1.5);
    track(t);
    const mat = netMat.clone();
    (mat as THREE.MeshBasicMaterial).map = t;
    track(mat);
    const net = new THREE.Mesh(track(new THREE.PlaneGeometry(len, netH)), mat);
    net.position.set(x, netH / 2, z);
    net.rotation.y = ry;
    scene.add(net);
    for (let s = -len / 2; s <= len / 2 + 0.01; s += 20) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(ry ? x : x + s, netH / 2, ry ? z + s : z);
      pole.castShadow = true;
      scene.add(pole);
    }
  }

  addBackdrop(scene, track);
  if (look.scenery !== 'none') addScenery(scene, track);

  // Start bases at the back center of each end.
  const sb = typeById(library, 'startbase');
  if (sb) {
    for (const side of [0, 1]) {
      const x = side === 0 ? sb.width / 2 : FIELD_LENGTH - sb.width / 2;
      const m = placeBunker({ x, y: FIELD_WIDTH / 2, rot: 90, orientation: 'upright' }, sb);
      track(m.geometry);
      track(m.material as THREE.Material);
      scene.add(m);
    }
  }

  // The layout's bunkers. Same-shaped bunkers share one built shape.
  const labelMats = new Map<string, THREE.MeshBasicMaterial>();
  const bunkerMeshes: THREE.Mesh[] = [];
  let nameSide: NameSide | undefined;
  let namesOn = true;
  /** Bunkers wearing a logo: their names go under it. */
  let worn = new Set<string>();
  const setWorn = (ids: Set<string>) => {
    const was = worn;
    worn = ids;
    for (const m of bunkerMeshes) if (was.has(m.userData.bunkerId) !== ids.has(m.userData.bunkerId)) relabel(m);
  };
  let kit: { worn: boolean; onReady: () => void } = { worn: false, onReady: () => {} };
  const setKit = (on: boolean, onReady: () => void) => {
    kit = { worn: on, onReady };
    for (const m of bunkerMeshes) wearBunker(m, on, onReady);
  };
  const relabel = (m: THREE.Mesh) => {
    const p = m.userData.placed as { b: PlacedBunker; t: BunkerType } | undefined;
    if (!p) return;
    addSideLabels(m, p.t, p.b, labelMats, nameSide, worn.has(p.b.id));
    for (const c of m.children) if (c.userData.nameLabel) c.visible = namesOn;
  };
  const cache: GeoCache = new Map();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const m = placeBunker(b, t, cache);
    track(m.material as THREE.Material);
    m.userData.ownAir = b.air;
    m.userData.bunkerId = b.id;
    m.userData.key = bunkerKey(b);
    m.userData.shapeKey = shapeKey(b);
    m.userData.placed = { b, t };
    bunkerMeshes.push(m);
    scene.add(m);
    addSideLabels(m, t, b, labelMats);
  }
  labelMats.forEach((mat) => {
    track(mat.map!);
    track(mat);
  });
  track(labelGeo);

  cache.forEach((g) => track(g));

  const setShadows = (on: boolean, r: THREE.WebGLRenderer) => {
    r.shadowMap.enabled = on;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = on;
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      (Array.isArray(mat) ? mat : [mat]).forEach((m) => (m.needsUpdate = true));
    });
  };

  /** The layout's air level for all bunkers; a bunker with its own level keeps it. */
  let airAll = 0;
  const setAir = (all: number) => {
    airAll = all;
    for (const m of bunkerMeshes) {
      const own = m.userData.ownAir as number | undefined;
      const a = own ?? all;
      ((m.material as THREE.Material).userData.air as { value: number }).value = a;
      for (const c of m.children) {
        if (!c.userData.base) continue;
        const k = c.userData.move as THREE.Vector3;
        c.position.copy(c.userData.base).add(new THREE.Vector3(k.x * Math.max(a, -0.6), k.y * a, k.z * Math.max(a, -0.6)));
      }
    }
  };

  // ---- The field: live bunker changes, and removed bunkers thrown over the net ----
  const flying: Array<{ m: THREE.Mesh; t: number; from: THREE.Vector3; to: THREE.Vector3; spin: THREE.Vector3 }> = [];
  const throwOut = (m: THREE.Mesh) => {
    const from = m.position.clone();
    // Over the nearest net: sideline or back line, whichever is closer, and well past it.
    const toSide = FIELD_WIDTH / 2 - Math.abs(from.z);
    const toEnd = FIELD_LENGTH / 2 - Math.abs(from.x);
    const to = from.clone();
    if (toSide <= toEnd) to.z = Math.sign(from.z || 1) * (FIELD_WIDTH / 2 + 22);
    else to.x = Math.sign(from.x || 1) * (FIELD_LENGTH / 2 + 22);
    flying.push({ m, t: 0, from, to, spin: new THREE.Vector3(1.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6) });
  };
  const syncBunkers = (bunkers: PlacedBunker[]) => {
    const want = new Map(bunkers.map((b) => [b.id, b]));
    for (let i = bunkerMeshes.length - 1; i >= 0; i--) {
      const m = bunkerMeshes[i];
      const b = want.get(m.userData.bunkerId as string);
      if (b && m.userData.key === bunkerKey(b)) {
        want.delete(b.id);
        continue;
      }
      bunkerMeshes.splice(i, 1);
      const sameShape = b && m.userData.shapeKey === shapeKey(b);
      if (!b) throwOut(m);
      else if (sameShape) {
        // Only moved or turned: keep the mesh.
        const p = toWorld(b.x, b.y);
        m.position.set(p.x, 0, p.z);
        m.rotation.y = (-b.rot * Math.PI) / 180;
        m.userData.key = bunkerKey(b);
        // A turn can change which end each face looks toward, so its names are put on again.
        m.userData.placed = { ...m.userData.placed, b };
        relabel(m);
        bunkerMeshes.push(m);
        want.delete(b.id);
      } else {
        scene.remove(m);
        (m.material as THREE.Material).dispose();
      }
    }
    for (const b of want.values()) {
      const t = typeById(library, b.typeId);
      if (!t) continue;
      const m = placeBunker(b, t, cache);
      m.userData.ownAir = b.air;
      m.userData.bunkerId = b.id;
      m.userData.key = bunkerKey(b);
      m.userData.shapeKey = shapeKey(b);
      const air = (m.material as THREE.Material).userData.air as { value: number } | undefined;
      if (air) air.value = b.air ?? airAll;
      m.userData.placed = { b, t };
      wearBunker(m, kit.worn, kit.onReady);
      bunkerMeshes.push(m);
      scene.add(m);
      relabel(m);
    }
  };
  /** Like a heavy balloon: a slow, high lob, tumbling end over end, a little bounce, then it's gone. */
  const FLY = 2.4;
  const tick = (dt: number) => {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt;
      const k = Math.min(1, f.t / FLY);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      f.m.position.lerpVectors(f.from, f.to, e);
      f.m.position.y = Math.sin(Math.PI * k) * 24;
      f.m.rotation.x += f.spin.x * dt;
      f.m.rotation.y += f.spin.y * dt;
      f.m.rotation.z += f.spin.z * dt;
      if (f.t > FLY + 0.8) {
        scene.remove(f.m);
        (f.m.material as THREE.Material).dispose();
        flying.splice(i, 1);
      }
    }
    return flying.length > 0;
  };

  let overlays: THREE.Group | null = null;
  const setOverlays = (zones: Zone[], marks: Mark[], shown: Partial<Record<MarkLayer, boolean>>, showZones = true, lane: LaneLook = { cones: false, heat: false, bounce: 100, wind: null, paint: STD_PAINT, gun: GUN_HEIGHT }, nameSide?: NameSide, picked?: string | null) => {
    if (overlays) {
      scene.remove(overlays);
      disposeTree(overlays);
    }
    overlays = buildOverlays(zones, marks, shown, showZones, lane, nameSide, picked);
    scene.add(overlays);
  };
  const handles = () => {
    const out: THREE.Object3D[] = [];
    overlays?.traverse((o) => o.userData.handle && out.push(o));
    return out;
  };
  const setNames = (on: boolean, side?: NameSide) => {
    namesOn = on;
    if (side !== nameSide) {
      nameSide = side;
      for (const m of bunkerMeshes) relabel(m);
    }
    for (const m of bunkerMeshes) for (const c of m.children) if (c.userData.nameLabel) c.visible = on;
  };

  const relight = () => {
    const old = env;
    env = pmrem.fromScene(skyScene);
    scene.environment = env.texture;
    old.dispose();
  };
  const setSun = (spot: SunSpot, refreshLight = false) => {
    const d = sunDirection(spot);
    u['sunPosition'].value.copy(d);
    sky2.material.uniforms['sunPosition'].value.copy(d);
    sun.position.copy(d).multiplyScalar(200);
    // Low sun: dimmer and warmer, like late in the day.
    const low = THREE.MathUtils.clamp(spot.el / 25, 0, 1);
    sun.intensity = look.sunIntensity * (0.45 + 0.55 * low);
    if (refreshLight) relight();
  };

  return {
    scene,
    sun,
    setShadows,
    setSun,
    relight,
    setAir,
    setOverlays,
    handles,
    setNames,
    setWorn,
    setKit,
    pickables: bunkerMeshes,
    syncBunkers,
    tick,
    dispose: () => {
      if (overlays) disposeTree(overlays);
      env.dispose();
      pmrem.dispose();
      disposables.forEach((d) => d.dispose());
      sky.geometry.dispose();
      sky.material.dispose();
      sky2.geometry.dispose();
      sky2.material.dispose();
    },
  };
}
