import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { BunkerType, Layout, Orientation, PlacedBunker } from './types';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { NXL_BLUE, NXL_RED, sideProfile, trianglePts, typeById } from './library';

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
  return Math.min(0.65, Math.min(...dims) * 0.14);
}

function roundedHull(corners: THREE.Vector3[], r: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (const c of corners) for (const d of SPHERE_DIRS) pts.push(c.clone().addScaledVector(d, r));
  const hull = new ConvexGeometry(pts);
  hull.deleteAttribute('normal');
  hull.deleteAttribute('uv');
  const g = mergeVertices(hull, 1e-4);
  hull.dispose();
  g.computeVertexNormals();
  return g;
}

/** Splits long flat triangles so the sides can bow out smoothly when over-filled. */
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

function latheCylinder(r: number, h: number): THREE.BufferGeometry {
  const e = Math.min(r * 0.25, h * 0.15, 0.6);
  // Soft domed top, like the renders.
  const dome = Math.min(r * 0.35, h * 0.15);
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
  const L = t.length;
  const W = t.width;
  const H = t.height;
  switch (t.shape) {
    case 'cylinder':
      return latheCylinder(L / 2, H);
    case 'beam': {
      // A long tube with rounded ends.
      const r = Math.min(H, W) / 2;
      const g = new THREE.CapsuleGeometry(r, Math.max(0.1, L - 2 * r), 12, 32);
      g.rotateZ(Math.PI / 2);
      g.translate(0, r, 0);
      return g;
    }
    case 'box':
      return roundedHull(boxCorners(L, H, W, roundness(L, H, W)), roundness(L, H, W));
    case 'startbase':
      return roundedHull(boxCorners(L, H, W, 0.4), 0.4);
    case 'wall': {
      // Mini wall, from the pro-field photos: a long, plain block, a bit narrower at the top,
      // with soft seams. Over-filling (the Air slider) makes its long sides bow out.
      const r = roundness(L, H, W);
      const top = Math.max(r * 2, W * 0.8);
      const corners: THREE.Vector3[] = [];
      for (const x of [-L / 2 + r, L / 2 - r]) {
        for (const z of [-W / 2 + r, W / 2 - r]) corners.push(new THREE.Vector3(x, r, z));
        for (const z of [-top / 2 + r, top / 2 - r]) corners.push(new THREE.Vector3(x, H - r, z));
      }
      return subdivide(roundedHull(corners, r), 1.2);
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
      return roundedHull(corners, r);
    }
    case 'triprism': {
      const r = roundness(L, W, H);
      const tri = insetTriangle(t, r);
      const corners: THREE.Vector3[] = [];
      for (const [x, z] of tri) for (const y of [r, H - r]) corners.push(new THREE.Vector3(x, y, z));
      return roundedHull(corners, r);
    }
    case 'triangle': {
      // Three-sided pyramid with the peak over the middle, rounded all over.
      const r = roundness(L, H) * 0.8;
      const corners = insetTriangle(t, r).map(([x, z]) => new THREE.Vector3(x, r, z));
      corners.push(new THREE.Vector3(0, H - r, 0));
      return roundedHull(corners, r);
    }
    case 'pyramid': {
      const r = roundness(L, H) * 0.8;
      const b = L / 2 - r;
      const top = Math.max(0.05, (t.topSize ?? L / 2) / 2 - r * 0.6);
      const corners: THREE.Vector3[] = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        corners.push(new THREE.Vector3(sx * b, r, sz * b));
        corners.push(new THREE.Vector3(sx * top, H - r, sz * top));
      }
      return roundedHull(corners, r);
    }
    case 'plus': {
      const r = roundness(W, H);
      const a = roundedHull(boxCorners(L, H, W, r), r);
      const b = roundedHull(boxCorners(W, H, L, r), r);
      const g = mergeGeometries([a, b])!;
      a.dispose();
      b.dispose();
      return g;
    }
  }
}

/** Builds a bunker standing on the ground, centered on (0, 0), in its own frame. */
export function bunkerGeometry(t: BunkerType, o: Orientation): THREE.BufferGeometry {
  const g = baseGeometry(t);
  if (o === 'lying') g.rotateX(Math.PI / 2);
  if (o === 'onEnd') g.rotateZ(Math.PI / 2);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  // Triangles are already centered on their middle point, like the 2D outline; only lift them.
  const keep = t.shape === 'triangle' || t.shape === 'triprism';
  g.translate(keep ? 0 : -(bb.min.x + bb.max.x) / 2, -bb.min.y, keep ? 0 : -(bb.min.z + bb.max.z) / 2);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const RED = new THREE.Color(NXL_RED);
const BLUE = new THREE.Color(NXL_BLUE);
const WHITE = new THREE.Color('#f2f2f2');
const NONE = 1e6;

/** How far the top moves between fully deflated and fully inflated, in feet (about 1 ft on big bunkers). */
export function airTravel(t: BunkerType): number {
  return Math.min(1, Math.max(0.35, t.height / 5.5));
}

/** Long bunkers get blue end panels, like the split red and blue panels on a real field. */
function endPanel(t: BunkerType, o: Orientation): number {
  if (o === 'onEnd') return NONE;
  if (t.shape === 'giantwedge' || t.shape === 'wall' || (t.shape === 'box' && t.length >= 8)) return t.length / 2 - Math.min(1.6, t.length * 0.16);
  return NONE;
}

/**
 * Stores what the shader needs on every vertex: where the blue top starts, the bunker's height,
 * how much it can puff up or sag, and how far each spot of the side bows out when over-filled.
 */
function paint(geo: THREE.BufferGeometry, t: BunkerType, o: Orientation): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  const Lx = Math.max(0.1, (bb.max.x - bb.min.x) / 2);
  let capY = bb.max.y - Math.min(0.9, H * 0.16);
  let capX = endPanel(t, o);
  let base = RED;
  if (t.shape === 'startbase') {
    base = WHITE;
    capY = NONE;
  } else if (t.shape === 'beam') {
    capY = NONE;
    capX = t.length / 2 - t.height * 0.3;
  }
  const colors = new Float32Array(n * 3);
  const info = new Float32Array(n * 4);
  const side = new Float32Array(n);
  const travel = t.shape === 'startbase' ? 0 : airTravel(t);
  // Mini walls bow out a lot in the middle of their long sides (Goldy's pro field photos).
  const isWall = t.shape === 'wall';
  for (let i = 0; i < n; i++) {
    colors.set([base.r, base.g, base.b], i * 3);
    info.set([capY, H, travel, capX], i * 4);
    side[i] = isWall ? 1.0 * Math.max(0, Math.cos((Math.PI / 2) * Math.min(1, Math.abs(pos.getX(i)) / Lx))) + 0.15 : 0.3 * travel;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aBunker', new THREE.BufferAttribute(info, 4));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  return geo;
}

// The bulge or sag, shared by the bunker and its outline so they always move together.
const AIR_VERTEX = `
{
  float H = max(aBunker.y, 0.01);
  float T = aBunker.z;
  float f = clamp(position.y / H, 0.0, 1.0);
  // Top rises or sinks by half the travel; the sides bulge most at mid height.
  transformed.y += uAir * 0.5 * T * f * f;
  vec2 side = normalize(vec2(normal.x, normal.z) + 1e-5);
  float sideAmt = length(vec2(normal.x, normal.z));
  transformed.xz += side * sideAmt * aSide * max(uAir, -0.6) * sin(3.14159 * f);
}`;

const NOISE_GLSL = `
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

export interface BunkerLook {
  /** Paint splatter and drips. */
  splat?: boolean;
  /** 0 = smooth realistic shading, 1 = flat cartoon bands. */
  toon?: number;
}

/** Adds the blue panels, the bulge or sag, paint hits and the half-cartoon shading to a material. */
export function patchBunkerMaterial(mat: THREE.Material, look: BunkerLook = {}): THREE.Material {
  // Each bunker has its own air value: -1 fully deflated, 0 normal, 1 fully inflated.
  const air = { value: 0 };
  mat.userData.air = air;
  const splat = look.splat ?? false;
  const toon = look.toon ?? 0;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAir = air;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBunker;
attribute float aSide;
uniform float uAir;
varying vec2 vLocal;
varying vec2 vCap;
varying vec3 vPaint;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vLocal = vec2(position.y, position.x);
vCap = vec2(aBunker.x, aBunker.w);
${AIR_VERTEX}
vPaint = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vLocal;
varying vec2 vCap;
varying vec3 vPaint;
${NOISE_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (vLocal.x > vCap.x || abs(vLocal.y) > vCap.y) diffuseColor.rgb = vec3(${BLUE.r.toFixed(4)}, ${BLUE.g.toFixed(4)}, ${BLUE.b.toFixed(4)});
${
  splat
    ? `{
  // Paint hits: blobs, flecks and a few drips running down, mostly low on the bunker.
  vec3 P = vPaint;
  float low = 1.0 - smoothstep(1.5, 5.5, vLocal.x);
  float s = dNoise(P * 0.8) * 0.55 + dNoise(P * 2.6) * 0.3 + dNoise(P * 7.0) * 0.15;
  float blob = smoothstep(0.745, 0.77, s + 0.06 * low);
  float drip = smoothstep(0.80, 0.83, dNoise(vec3(P.x * 5.0, P.y * 0.22, P.z * 5.0))) * smoothstep(0.62, 0.72, s + 0.06 * low);
  float hit = max(blob, drip);
  float h = dNoise(P * 0.12 + 7.3);
  vec3 c = h < 0.4 ? vec3(1.0, 0.82, 0.12) : (h < 0.62 ? vec3(1.0, 0.42, 0.68) : vec3(1.0, 0.52, 0.1));
  diffuseColor.rgb = mix(diffuseColor.rgb, c, hit * 0.8);
}`
    : ''
}`,
      );
    if (toon > 0) {
      // Halfway between real and cartoon: blend the light into a few soft bands.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
  float lum = max(dot(outgoingLight, vec3(0.299, 0.587, 0.114)), 1e-4);
  float band = floor(lum * 4.0 + 0.5) / 4.0;
  float soft = mix(lum, max(band, 0.12), ${toon.toFixed(2)});
  outgoingLight *= soft / lum;
}
#include <opaque_fragment>`,
      );
    }
  };
  mat.customProgramCacheKey = () => `dodgy-bunker-${splat ? 1 : 0}-${toon}`;
  return mat;
}

/** The dark cartoon outline: an inside-out copy pushed out a little, moving with the bunker's air. */
export function outlineMaterial(air: { value: number }, width = 0.14): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color: 0x1a1214, side: THREE.BackSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAir = air;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBunker;
attribute float aSide;
uniform float uAir;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${AIR_VERTEX}
transformed += normalize(normal) * ${width.toFixed(3)};`,
      );
  };
  mat.customProgramCacheKey = () => `dodgy-outline-${width}`;
  return mat;
}

function bunkerMaterial(): THREE.Material {
  // Inflatable vinyl: smooth with a soft sheen, shaded halfway to a cartoon.
  return patchBunkerMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, envMapIntensity: 0.6 }), { splat: true, toon: 0.5 });
}

export type GeoCache = Map<string, THREE.BufferGeometry>;

/** The painted shape for a bunker type, built once and shared by every copy. */
export function bunkerMesh(t: BunkerType, o: Orientation, cache?: GeoCache): THREE.BufferGeometry {
  const key = [t.id, o, t.length, t.width, t.height, t.topSize].join('|');
  let g = cache?.get(key);
  if (!g) {
    g = paint(bunkerGeometry(t, o), t, o);
    cache?.set(key, g);
  }
  return g;
}


export function placeBunker(b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, t: BunkerType, cache?: GeoCache): THREE.Mesh {
  const mesh = new THREE.Mesh(bunkerMesh(t, b.orientation, cache), bunkerMaterial());
  const p = toWorld(b.x, b.y);
  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.y = (-b.rot * Math.PI) / 180;
  if (b.flip) mesh.scale.z = -1;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const air = (mesh.material as THREE.Material).userData.air as { value: number };
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial(air));
  outline.name = 'outline';
  mesh.add(outline);
  return mesh;
}

function grassTexture(stripes: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f6a26';
  ctx.fillRect(0, 0, size, size);
  if (stripes) {
    // Mowing stripes: one light and one dark band per texture tile.
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(0, 0, size / 2, size);
  }
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 38;
    img.data[i] = Math.max(0, img.data[i] + n * 0.6);
    img.data[i + 1] = Math.max(0, img.data[i + 1] + n);
    img.data[i + 2] = Math.max(0, img.data[i + 2] + n * 0.4);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const FIELD_PAD = 10; // feet of turf drawn around the lines

/** One big painted texture for the field: stripes, grass grain, grid lines and numbers. */
function fieldTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const PX = 16; // pixels per foot
  const W = (FIELD_LENGTH + FIELD_PAD * 2) * PX;
  const H = (FIELD_WIDTH + FIELD_PAD * 2) * PX;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f6e24';
  ctx.fillRect(0, 0, W, H);
  const fx = (x: number) => (x + FIELD_PAD) * PX;
  const fy = (y: number) => (y + FIELD_PAD) * PX;
  // Mowing stripes every 10 ft.
  for (let x = -FIELD_PAD; x < FIELD_LENGTH + FIELD_PAD; x += 10) {
    if (Math.floor(x / 10) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(fx(x), 0, 10 * PX, H);
    }
  }
  // Grass grain.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 34;
    d[i] += n * 0.5;
    d[i + 1] += n;
    d[i + 2] += n * 0.35;
  }
  ctx.putImageData(img, 0, 0);
  // Grid and boundary.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 0.22 * PX;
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
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.4 * PX;
  ctx.strokeRect(fx(0), fy(0), FIELD_LENGTH * PX, FIELD_WIDTH * PX);
  ctx.beginPath();
  ctx.moveTo(fx(FIELD_LENGTH / 2), fy(0));
  ctx.lineTo(fx(FIELD_LENGTH / 2), fy(FIELD_WIDTH));
  ctx.stroke();
  // Numbers along both sidelines, readable from that sideline.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (text: string, x: number, y: number, flip: boolean, size: number) => {
    ctx.save();
    ctx.translate(fx(x), fy(y));
    if (flip) ctx.rotate(Math.PI);
    ctx.font = `italic 600 ${size * PX}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (let x = 10; x < FIELD_LENGTH; x += 10) {
    label(String(x), x, FIELD_WIDTH - 5, false, 3.2);
    label(String(FIELD_LENGTH - x), x, 5, true, 3.2);
  }
  label('75', FIELD_LENGTH / 2, FIELD_WIDTH - 5, false, 4.2);
  label('75', FIELD_LENGTH / 2, 5, true, 4.2);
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
const ray = new THREE.Raycaster();

function labelMaterial(text: string, mats: Map<string, THREE.MeshBasicMaterial>): THREE.MeshBasicMaterial {
  let mat = mats.get(text);
  if (mat) return mat;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = "800 64px 'Arial Rounded MT Bold', 'SF Pro Rounded', ui-rounded, 'Trebuchet MS', system-ui, sans-serif";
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

/** Finds two spots on the bunker's sides (found by aiming at it) and lays the name text flat on them. */
function addSideLabels(mesh: THREE.Mesh, t: BunkerType, b: PlacedBunker, mats: Map<string, THREE.MeshBasicMaterial>) {
  if (t.shape === 'startbase') return;
  const text = (b.name?.trim() || t.name).toUpperCase();
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  const size = bb.getSize(new THREE.Vector3());
  const probe = new THREE.Mesh(geo);
  const mat = labelMaterial(text, mats);
  const y = H * (t.shape === 'triangle' || t.shape === 'pyramid' ? 0.33 : t.shape === 'wall' ? 0.45 : 0.5);
  const dirs: THREE.Vector3[] = t.shape === 'triangle' ? [new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(Math.cos(Math.PI / 3), 0, Math.sin(Math.PI / 3))]
    : t.shape === 'beam' || size.x > size.z * 1.2 ? [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]
    : [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];
  for (const d of dirs) {
    const from = d.clone().multiplyScalar(-50).add(new THREE.Vector3(0, y, 0));
    ray.set(from, d);
    const hit = ray.intersectObject(probe, false)[0];
    if (!hit || !hit.face) continue;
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
    label.userData.move = airMoveAt(geo, hit.face, hit.point, H, airTravel(t));

    mesh.add(label);
  }
}


export interface FieldScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setShadows: (on: boolean, renderer: THREE.WebGLRenderer) => void;
  setAir: (all: number) => void;
  dispose: () => void;
}

/** Simple low-poly trees around the park and a few puffy clouds, for a friendly setting. */
function addScenery(scene: THREE.Scene, track: <T extends { dispose: () => void }>(x: T) => T) {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const trees: Array<{ x: number; z: number; s: number }> = [];
  for (let i = 0; i < 140; i++) {
    const a = rnd() * Math.PI * 2;
    // An oval ring well outside the netting.
    const rx = 140 + rnd() * 260;
    const rz = 110 + rnd() * 220;
    trees.push({ x: Math.cos(a) * rx, z: Math.sin(a) * rz, s: 0.8 + rnd() * 0.9 });
  }
  const crownGeo = track(new THREE.IcosahedronGeometry(1, 0));
  const pineGeo = track(new THREE.ConeGeometry(1, 2.4, 7));
  const trunkGeo = track(new THREE.CylinderGeometry(0.35, 0.5, 1, 6));
  const crownMat = track(new THREE.MeshStandardMaterial({ color: 0x5a8f3c, flatShading: true, roughness: 0.9 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x2f7a45, flatShading: true, roughness: 0.9 }));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x7a5236, flatShading: true, roughness: 1 }));
  const round = trees.filter((_, i) => i % 3 !== 0);
  const pines = trees.filter((_, i) => i % 3 === 0);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, round.length);
  const cones = new THREE.InstancedMesh(pineGeo, pineMat, pines.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  trees.forEach((t, i) => {
    const h = 9 * t.s;
    m.compose(new THREE.Vector3(t.x, h / 2, t.z), q, new THREE.Vector3(1.4 * t.s, h, 1.4 * t.s));
    trunks.setMatrixAt(i, m);
  });
  round.forEach((t, i) => {
    q.setFromAxisAngle(up, t.x);
    m.compose(new THREE.Vector3(t.x, 9 * t.s + 8 * t.s, t.z), q, new THREE.Vector3(11 * t.s, 10 * t.s, 11 * t.s));
    crowns.setMatrixAt(i, m);
  });
  q.identity();
  pines.forEach((t, i) => {
    m.compose(new THREE.Vector3(t.x, 9 * t.s + 12 * t.s, t.z), q, new THREE.Vector3(8 * t.s, 12 * t.s, 8 * t.s));
    cones.setMatrixAt(i, m);
  });
  for (const im of [crowns, cones, trunks]) {
    im.castShadow = true;
    scene.add(im);
  }

  // Puffy clouds: clusters of soft white balls, far away.
  const puffGeo = track(new THREE.IcosahedronGeometry(1, 2));
  const puffMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff4ea, emissiveIntensity: 0.45, fog: false }));
  const puffs: THREE.Matrix4[] = [];
  for (let c = 0; c < 9; c++) {
    const a = rnd() * Math.PI * 2;
    const d = 900 + rnd() * 500;
    const cx = Math.cos(a) * d;
    const cz = Math.sin(a) * d;
    const cy = 220 + rnd() * 200;
    const n = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const r = 35 + rnd() * 40;
      const off = (k - n / 2) * 45;
      const p = new THREE.Vector3(cx - Math.sin(a) * off, cy + rnd() * 25, cz + Math.cos(a) * off);
      puffs.push(new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(r * 1.3, r * 0.8, r * 1.3)));
    }
  }
  const clouds = new THREE.InstancedMesh(puffGeo, puffMat, puffs.length);
  puffs.forEach((pm, i) => clouds.setMatrixAt(i, pm));
  scene.add(clouds);
}

export function buildFieldScene(layout: Layout, library: BunkerType[], renderer: THREE.WebGLRenderer): FieldScene {
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // Afternoon sun: about 35 degrees up, coming from the south-west.
  const elevation = 28;
  const azimuth = 225;
  const phi = THREE.MathUtils.degToRad(90 - elevation);
  const theta = THREE.MathUtils.degToRad(azimuth);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

  const sky = new Sky();
  sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  // Warm, late-afternoon sky like the art references.
  u['turbidity'].value = 7;
  u['rayleigh'].value = 1.8;
  u['mieCoefficient'].value = 0.005;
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
  const env = pmrem.fromScene(skyScene);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.3;
  track(env);
  track(pmrem);

  const sun = new THREE.DirectionalLight(0xffe4c0, 2.0);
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
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a6a32, 0.55));

  scene.fog = new THREE.Fog(0xc9d8e6, 350, 1800);

  // Ground: mown turf on the field, plainer grass around it.
  const outerTex = track(grassTexture(false));
  outerTex.repeat.set(60, 60);
  const outer = new THREE.Mesh(track(new THREE.PlaneGeometry(1200, 1200)), track(new THREE.MeshStandardMaterial({ map: outerTex, roughness: 1, color: 0xb8c8a8 })));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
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
  const netMat = track(new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0x1d3a22 }));
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.6, metalness: 0.4 }));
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

  addScenery(scene, track);

  // Start bases at the back center of each end.
  const sb = typeById(library, 'startbase');
  if (sb) {
    for (const side of [0, 1]) {
      const x = side === 0 ? sb.width / 2 : FIELD_LENGTH - sb.width / 2;
      const m = placeBunker({ x, y: FIELD_WIDTH / 2, rot: 90, orientation: 'upright' }, sb);
      track(m.geometry);
      track(m.material as THREE.Material);
      track((m.getObjectByName('outline') as THREE.Mesh).material as THREE.Material);
      scene.add(m);
    }
  }

  // The layout's bunkers. Same-shaped bunkers share one built shape.
  const labelMats = new Map<string, THREE.MeshBasicMaterial>();
  const bunkerMeshes: THREE.Mesh[] = [];
  const cache: GeoCache = new Map();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const m = placeBunker(b, t, cache);
    track(m.material as THREE.Material);
    track((m.getObjectByName('outline') as THREE.Mesh).material as THREE.Material);
    m.userData.ownAir = b.air;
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
  const setAir = (all: number) => {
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

  return {
    scene,
    sun,
    setShadows,
    setAir,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      sky.geometry.dispose();
      sky.material.dispose();
      sky2.geometry.dispose();
      sky2.material.dispose();
    },
  };
}
